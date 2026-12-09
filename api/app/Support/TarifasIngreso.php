<?php

declare(strict_types=1);

namespace App\Support;

use App\Exceptions\ApiException;

/** Una tarifa conserva su identidad aunque cambie su nombre o precio. */
final class TarifasIngreso
{
    public static function catalogo(): array
    {
        return array_map(static function (array $t): array {
            $t['clave'] = 'tarifa_'.$t['id'];
            $t['clave_legacy'] = $t['columna_legacy'] ?? $t['clave'];

            return $t;
        }, Db::all('SELECT t.id,t.categoria,t.descripcion,t.precio,t.edad_minima,t.edad_maxima,t.activo,m.columna AS columna_legacy FROM tarifas t LEFT JOIN tarifa_claves_legacy m ON m.tarifa_id=t.id WHERE t.activo=1 ORDER BY t.id'));
    }

    public static function entrada(array $input): array
    {
        $catalogo = self::catalogo();
        $lines = [];
        $seen = [];
        foreach ($catalogo as $t) {
            $seen[$t['clave_legacy']] = ($seen[$t['clave_legacy']] ?? 0) + 1;
        }
        foreach ($catalogo as $t) {
            $key = $t['clave'];
            $old = $t['clave_legacy'];
            $raw = $input[$key] ?? $input[$old] ?? 0;
            $qty = filter_var($raw, FILTER_VALIDATE_INT);
            if ($qty === false || $qty < 0 || $qty > 10000) {
                throw ApiException::make('Cantidad de entradas inválida', 422);
            }
            if (! isset($input[$key]) && $qty > 0 && $seen[$old] > 1) {
                throw ApiException::make('Seleccione la tarifa por su identificador', 422);
            }
            if ($qty > 0) {
                $lines[] = ['tarifa_id' => (int) $t['id'], 'descripcion' => 'ACCESO '.mb_strtoupper($t['categoria']), 'cantidad' => $qty, 'precio_unitario' => $t['precio']];
            }
        }
        $valid = array_column($catalogo, 'clave');
        foreach ($input as $key => $value) {
            if (str_starts_with((string) $key, 'tarifa_') && ! in_array($key, $valid, true) && (float) $value !== 0.0) {
                throw ApiException::make('La tarifa ya no está disponible', 422);
            }
        }

        return $lines;
    }

    public static function guardar(int $id, array $lines): void
    {
        foreach ($lines as $l) {
            Db::insert('INSERT INTO ingreso_detalles_tarifas (ingreso_id,tarifa_id,descripcion,cantidad,precio_unitario) VALUES (?,?,?,?,?)',
                [$id, $l['tarifa_id'], $l['descripcion'], $l['cantidad'], $l['precio_unitario']]);
        }
        Db::run('UPDATE ingresos SET tarifas_normalizadas=1, personas_detalle=? WHERE id=?', [array_sum(array_column($lines, 'cantidad')), $id]);
    }

    public static function lineas(int $id): array
    {
        return Db::all('SELECT id,tarifa_id,descripcion,cantidad,precio_unitario,precio_unitario AS precio FROM ingreso_detalles_tarifas WHERE ingreso_id=? ORDER BY id', [$id]);
    }

    public static function hidratar(array $cuentas): array
    {
        if (! $cuentas) {
            return [];
        }
        $ids = array_column(array_filter($cuentas, static fn ($i) => ! empty($i['tarifas_normalizadas'])), 'id');
        $by = [];
        if ($ids) {
            $marks = implode(',', array_fill(0, count($ids), '?'));
            foreach (Db::all("SELECT id,ingreso_id,tarifa_id,descripcion,cantidad,precio_unitario FROM ingreso_detalles_tarifas WHERE ingreso_id IN ($marks) ORDER BY id", $ids) as $l) {
                $by[$l['ingreso_id']][] = $l;
            }
        }
        $cat = self::catalogo();
        foreach ($cuentas as &$i) {
            foreach ($cat as $t) {
                $i[$t['clave']] = empty($i['tarifas_normalizadas']) ? (int) ($i[$t['clave_legacy']] ?? 0) : 0;
            }
            if (! empty($i['tarifas_normalizadas'])) {
                $i['total_personas'] = (int) $i['personas_detalle'];
                $i['tarifas_aplicadas'] = $by[$i['id']] ?? [];
                foreach ($i['tarifas_aplicadas'] as $l) {
                    $i['tarifa_'.$l['tarifa_id']] = ($i['tarifa_'.$l['tarifa_id']] ?? 0) + (int) $l['cantidad'];
                }
            }
        }
        unset($i);

        return $cuentas;
    }

    /** Se llama con el ingreso bloqueado y dentro de su transacción. */
    public static function ajustar(array $i, array $input): array
    {
        $catalogo = self::catalogo();
        $by = [];
        foreach ($catalogo as $t) {
            $by[$t['clave']] = $t;
            if (! isset($by[$t['clave_legacy']])) {
                $by[$t['clave_legacy']] = $t;
            }
        }
        $lines = self::lineas((int) $i['id']);
        foreach ($lines as $l) {
            $key = 'tarifa_'.$l['tarifa_id'];
            if (! isset($by[$key])) {
                $by[$key] = ['id' => $l['tarifa_id'], 'activo' => 0];
            }
        }
        $cambiadas = [];
        foreach ($input as $key => $raw) {
            if (! str_starts_with((string) $key, 'tarifa_') && ! str_starts_with((string) $key, 'cantidad_')) {
                continue;
            }
            if ($key === 'cantidad_candados') {
                continue;
            }
            $delta = filter_var($raw, FILTER_VALIDATE_INT);
            if ($delta === false || abs($delta) > 10000) {
                throw ApiException::make('Cantidad de entradas inválida', 422);
            }
            if ($delta === 0) {
                continue;
            }
            $t = $by[$key] ?? null;
            if (! $t) {
                throw ApiException::make('Tarifa no encontrada', 422);
            }
            if (isset($cambiadas[$t['id']])) {
                throw ApiException::make('Tarifa repetida en el ajuste', 422);
            }
            $cambiadas[$t['id']] = true;
            if ($delta > 0) {
                if (empty($t['activo'])) {
                    throw ApiException::make('La tarifa está desactivada', 422);
                }
                self::guardarLinea((int) $i['id'], $t, $delta);
            } else {
                $restantes = -$delta;
                foreach (array_reverse($lines) as $l) {
                    if ((int) $l['tarifa_id'] !== (int) $t['id']) {
                        continue;
                    }
                    $n = min($restantes, (int) $l['cantidad']);
                    if ($n === (int) $l['cantidad']) {
                        Db::run('DELETE FROM ingreso_detalles_tarifas WHERE id=?', [$l['id']]);
                    } else {
                        Db::run('UPDATE ingreso_detalles_tarifas SET cantidad=cantidad-? WHERE id=?', [$n, $l['id']]);
                    }
                    $restantes -= $n;
                    if ($restantes === 0) {
                        break;
                    }
                }
                if ($restantes > 0) {
                    throw ApiException::make('No se pueden quitar más entradas de las registradas', 422);
                }
            }
        }
        $tot = Db::one('SELECT COALESCE(SUM(cantidad),0) personas,COALESCE(SUM(cantidad*precio_unitario),0) acceso FROM ingreso_detalles_tarifas WHERE ingreso_id=?', [$i['id']]);
        if ((float) $tot['acceso'] > 99999999.99) {
            throw ApiException::make('El acceso supera el importe permitido', 422);
        }
        $nuevo = (float) $tot['acceso'] + (float) $i['subtotal_consumos'] + (float) $i['subtotal_servicios'] - (float) $i['descuento'] + (float) $i['penalidad'];
        if ($nuevo < (float) $i['monto_pagado_inicio'] - 0.005) {
            throw ApiException::make('El cambio deja un importe por devolver; revise los pagos antes de quitar entradas.', 409);
        }
        $deltaLlaves = filter_var($input['cantidad_candados'] ?? 0, FILTER_VALIDATE_INT);
        if ($deltaLlaves === false || abs($deltaLlaves) > 10000) {
            throw ApiException::make('Cantidad de llaves inválida', 422);
        }
        $llaves = (int) $i['llaves_entregadas'] + $deltaLlaves;
        if ($llaves < (int) $i['llaves_devueltas']) {
            throw ApiException::make('Las llaves entregadas no pueden ser menos que las devueltas', 422);
        }
        Db::run('UPDATE ingresos SET personas_detalle=?,subtotal_acceso=?,llaves_entregadas=? WHERE id=?', [$tot['personas'], $tot['acceso'], $llaves, $i['id']]);

        return ['id' => $i['id'], 'costo_adicional' => (float) $tot['acceso'] - (float) $i['subtotal_acceso']];
    }

    private static function guardarLinea(int $id, array $t, int $cantidad): void
    {
        Db::insert('INSERT INTO ingreso_detalles_tarifas (ingreso_id,tarifa_id,descripcion,cantidad,precio_unitario) VALUES (?,?,?,?,?)',[$id, $t['id'], 'ACCESO '.mb_strtoupper($t['categoria']), $cantidad, $t['precio']]);
    }
}
