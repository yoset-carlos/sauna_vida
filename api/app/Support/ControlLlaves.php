<?php

declare(strict_types=1);

namespace App\Support;

use App\Exceptions\ApiException;
use Illuminate\Support\Facades\DB;

/** La conexión seleccionada por la instalación delimita catálogo, configuración y usuarios. */
final class ControlLlaves
{
    public static function actor(string $permiso = 'OPERAR'): int
    {
        $id = Actor::autenticado();
        if (! DB::table('usuarios')->where(['id' => $id, 'activo' => 1])->exists()) {
            throw ApiException::make('Usuario inactivo', 403);
        }
        if (Rol::tiene($id, 'ADMINISTRADOR')) {
            return $id;
        }
        if ($permiso === 'OPERAR' && Rol::tiene($id, 'RECEPCIONISTA')) {
            return $id;
        }
        if (in_array($permiso, ['PERDIDA', 'RECUPERACION', 'HISTORIAL'], true) && DB::table('llave_permisos')->where(['usuario_id' => $id, 'permiso' => $permiso])->exists()) {
            return $id;
        }
        throw ApiException::make('No tiene permiso para esta operación de llaves', 403);
    }

    public static function configuracion(bool $lock = false, bool $compartido = false): array
    {
        $q = DB::table('control_llaves')->where('id', 1);
        $c = (array) ($compartido ? $q->sharedLock()->first() : ($lock ? $q->lockForUpdate()->first() : $q->first()));
        $c['penalidad_activa'] = (bool) $c['penalidad_activa'];

        return $c;
    }

    public static function prepararIngreso(array $input): array
    {
        $actor = self::actor();
        $c = self::configuracion(true, true);
        $c['actor'] = $actor;
        if (($c['modalidad'] === 'NUMERACION' && ! isset($input['control_llaves_version'])) ||
            (isset($input['control_llaves_version']) && (int) $input['control_llaves_version'] !== $c['version'])) {
            throw ApiException::make('La configuración de llaves cambió. Actualice el formulario.', 409);
        }
        if ($c['modalidad'] === 'CANTIDAD' && ! empty($input['llave_ids'])) {
            throw ApiException::make('La modalidad actual utiliza cantidades', 422);
        }

        return $c;
    }

    public static function ids(mixed $value): array
    {
        if (! is_array($value) || count($value) > 500) {
            throw ApiException::make('Seleccione hasta 500 llaves', 422);
        }
        $ids = [];
        foreach ($value as $v) {
            if (filter_var($v, FILTER_VALIDATE_INT) === false || (int) $v < 1) {
                throw ApiException::make('Identificador de llave inválido', 422);
            }
            $ids[] = (int) $v;
        }
        if (count($ids) !== count(array_unique($ids))) {
            throw ApiException::make('La selección contiene llaves repetidas', 422);
        }
        sort($ids);

        return $ids;
    }

    /** Requiere transacción y bloqueo previo del ingreso; orden estable de llaves. */
    public static function asignar(int $ingresoId, array $ids, int $actor): void
    {
        if (! $ids) {
            return;
        }
        $rows = DB::table('llaves')->whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get();
        if (count($rows) !== count($ids)) {
            throw ApiException::make('Alguna llave no existe en este establecimiento', 422);
        }
        if (DB::table('llave_asignaciones')->whereIn('llave_activa', $ids)->lockForUpdate()->first()) {
            throw ApiException::make('Alguna llave ya está ocupada. Actualice la selección.', 409);
        }
        foreach ($rows as $l) {
            if ($l->estado_operativo !== 'ACTIVA') {
                throw ApiException::make('La llave '.$l->codigo.' no está operativa', 409);
            }
        }
        DB::table('llave_asignaciones')->insert($rows->map(fn ($l) => [
            'llave_id' => $l->id, 'ingreso_id' => $ingresoId, 'codigo' => $l->codigo, 'entregada_por' => $actor,
        ])->all());
        $asignadas = DB::table('llave_asignaciones')->where('ingreso_id', $ingresoId)->whereIn('llave_activa', $ids)->get();
        $cliente = DB::table('ingresos')->where('id', $ingresoId)->value('cliente_id');
        DB::table('llave_eventos')->insert($asignadas->map(fn ($a) => [
            'tipo' => 'ENTREGA', 'usuario_id' => $actor, 'llave_id' => $a->llave_id, 'asignacion_id' => $a->id, 'ingreso_id' => $ingresoId, 'cliente_id' => $cliente,
        ])->all());
        DB::table('ingresos')->where('id', $ingresoId)->increment('llaves_entregadas', count($ids));
    }

    public static function evento(string $tipo, int $actor, array $data = []): void
    {
        if (! empty($data['ingreso_id']) && ! array_key_exists('cliente_id', $data)) {
            $data['cliente_id'] = DB::table('ingresos')->where('id', $data['ingreso_id'])->value('cliente_id');
        }
        DB::table('llave_eventos')->insert($data + ['tipo' => $tipo, 'usuario_id' => $actor]);
    }

    /** Sin consultas al catálogo para lotes compuestos únicamente por cantidades. */
    public static function hidratar(array $rows): array
    {
        $ids = array_column(array_filter($rows, fn ($r) => ($r['modalidad_llaves'] ?? 'CANTIDAD') === 'NUMERACION'), 'id');
        if (! $ids) {
            return $rows;
        }
        $all = DB::table('llave_asignaciones')->whereIn('ingreso_id', $ids)->orderBy('id')->get()->groupBy('ingreso_id');
        foreach ($rows as &$r) {
            if ($r['modalidad_llaves'] === 'NUMERACION') {
                $as = $all[$r['id']] ?? collect();
                $r['llaves_asignadas'] = $as->map(fn ($a) => (array) $a)->all();
                $r['llaves_pendientes'] = $as->whereNull('resuelta_at')->count();
            }
        }

        return $rows;
    }

    public static function pendientes(array $ingreso): int
    {
        return $ingreso['modalidad_llaves'] === 'NUMERACION'
            ? DB::table('llave_asignaciones')->where('ingreso_id', $ingreso['id'])->whereNull('resuelta_at')->count()
            : max(0, (int) $ingreso['llaves_entregadas'] - (int) $ingreso['llaves_devueltas']);
    }

    public static function finalizarSiCorresponde(int $id): void
    {
        $i = (array) DB::table('ingresos')->where('id', $id)->first();
        if ($i['estado'] !== 'PENDIENTE_DEVOLUCION') {
            return;
        }
        if (self::pendientes($i) > 0 || DB::table('consumos')->where(['ingreso_id' => $id, 'tipo' => 'ALQUILER', 'estado_alquiler' => 'EN_USO'])->exists() || DB::table('servicios_activos')->where('ingreso_id', $id)->where('estado', '!=', 'FINALIZADO')->exists()) {
            return;
        }
        $estado = (float) $i['total'] <= (float) $i['monto_pagado_inicio'] + 0.005 ? 'FINALIZADO' : 'PENDIENTE_PAGO';
        DB::table('ingresos')->where('id', $id)->update(['estado' => $estado, 'fecha_salida' => $estado === 'FINALIZADO' ? now() : null]);
    }

    public static function operar(array $p, string $tipo): array
    {
        $actor = self::actor($tipo === 'PERDIDA' ? 'PERDIDA' : 'OPERAR');
        $clave = $p['operacion_id'] ?? '';
        if (! is_string($clave) || ! preg_match('/^[a-zA-Z0-9-]{8,64}$/', $clave)) {
            throw ApiException::make('Identificador de operación obligatorio', 422);
        }
        $ingresoId = filter_var($p['ingreso_id'] ?? null, FILTER_VALIDATE_INT);
        if (! $ingresoId) {
            throw ApiException::make('Cuenta requerida', 422);
        }
        $ids = self::ids($p[$tipo === 'ENTREGA' ? 'llave_ids' : 'asignacion_ids'] ?? []);
        $cantidad = filter_var($p['cantidad'] ?? 0, FILTER_VALIDATE_INT);
        $nota = trim((string) ($p['observaciones'] ?? ''));
        if (mb_strlen($nota) > 2000) {
            throw ApiException::make('Observaciones demasiado extensas', 422);
        }
        $hash = hash('sha256', json_encode([$tipo, $ids, $cantidad, $nota]));

        return DB::transaction(function () use ($tipo, $actor, $clave, $ingresoId, $ids, $cantidad, $nota, $hash) {
            $config = self::configuracion(true, true);
            $i = (array) DB::table('ingresos')->where('id', $ingresoId)->lockForUpdate()->first();
            if (! $i) {
                throw ApiException::make('Cuenta no encontrada', 404);
            }
            $prev = DB::table('ingreso_operaciones')->where(['ingreso_id' => $ingresoId, 'clave' => $clave])->first();
            if ($prev) {
                if ($prev->solicitud_hash !== $hash || (int) $prev->usuario_id !== $actor) {
                    throw ApiException::make('La operación ya existe con otros datos o responsable', 409);
                }

                return json_decode($prev->respuesta, true);
            }
            if (! in_array($i['estado'], ['ACTIVO', 'PENDIENTE_PAGO', 'PENDIENTE_DEVOLUCION'], true)) {
                throw ApiException::make('La cuenta no admite esta operación', 409);
            }
            if ($tipo === 'ENTREGA' && $i['estado'] === 'PENDIENTE_DEVOLUCION') {
                throw ApiException::make('La visita ya fue cobrada; no admite nuevas entregas', 409);
            }
            $bloqueado = false;
            if ($i['modalidad_llaves'] === 'CANTIDAD') {
                if ($ids || ! is_int($cantidad) || $cantidad < 1 || $cantidad > 10000 || $tipo === 'PERDIDA') {
                    throw ApiException::make('Indique una cantidad válida', 422);
                }
                $col = $tipo === 'ENTREGA' ? 'llaves_entregadas' : 'llaves_devueltas';
                if ($tipo !== 'ENTREGA' && $cantidad > self::pendientes($i)) {
                    throw ApiException::make('La cantidad supera los candados pendientes', 422);
                }
                if ($tipo === 'ENTREGA' && (int) $i['llaves_entregadas'] + $cantidad > 10000) {
                    throw ApiException::make('Cantidad fuera del límite', 422);
                }
                DB::table('ingresos')->where('id', $ingresoId)->increment($col, $cantidad);
                self::evento($tipo, $actor, ['ingreso_id' => $ingresoId, 'observaciones' => 'Cantidad: '.$cantidad]);
            } elseif ($tipo === 'ENTREGA') {
                if (! $ids) {
                    throw ApiException::make('Seleccione al menos una llave', 422);
                }
                if ($i['estado'] === 'PENDIENTE_DEVOLUCION') {
                    throw ApiException::make('La visita ya fue cobrada; no admite nuevas entregas', 409);
                }
                self::asignar($ingresoId, $ids, $actor);
            } else {
                if (! $ids || ($tipo === 'PERDIDA' && count($ids) !== 1)) {
                    throw ApiException::make('Seleccione las asignaciones a resolver', 422);
                }
                // El ingreso bloqueado impide que se cambien sus asignaciones mientras se leen.
                $rows = DB::table('llave_asignaciones')->where('ingreso_id', $ingresoId)->whereIn('id', $ids)->orderBy('llave_id')->get();
                if (count($rows) !== count($ids)) {
                    throw ApiException::make('La llave no pertenece a esta cuenta', 422);
                }
                DB::table('llaves')->whereIn('id', $rows->pluck('llave_id'))->orderBy('id')->lockForUpdate()->get();
                foreach ($rows as $a) {
                    if ($a->resuelta_at !== null) {
                        throw ApiException::make('Esta asignación ya fue resuelta', 409);
                    }
                }
                if ($tipo === 'DEVOLUCION') {
                    DB::table('llave_asignaciones')->whereIn('id', $ids)->update(['resuelta_at' => now(), 'resuelta_por' => $actor, 'resolucion' => 'DEVUELTA']);
                    DB::table('ingresos')->where('id', $ingresoId)->increment('llaves_devueltas', count($ids));
                    DB::table('llave_eventos')->insert($rows->map(fn ($a) => [
                        'tipo' => $tipo, 'usuario_id' => $actor, 'llave_id' => $a->llave_id, 'asignacion_id' => $a->id, 'ingreso_id' => $ingresoId, 'cliente_id' => $i['cliente_id'], 'observaciones' => $nota,
                    ])->all());
                } else {
                    foreach ($rows as $a) {
                        $cargo = 0;
                        if ($tipo === 'PERDIDA') {
                            if ($nota === '') {
                                throw ApiException::make('Describa la pérdida', 422);
                            }
                            $pagada = $i['estado'] === 'PENDIENTE_DEVOLUCION';
                            $cargo = $config['penalidad_activa'] ? (float) $config['penalidad_importe'] : 0;
                            $bloqueado = $pagada && $cargo > 0;
                            DB::table('llaves')->where('id', $a->llave_id)->update(['estado_operativo' => 'PERDIDA']);
                            if ($cargo > 0 && ! $bloqueado) {
                                if ((float) $i['total'] + $cargo > 99999999.99) {
                                    throw ApiException::make('La penalidad supera el límite de la cuenta', 422);
                                }
                                DB::table('ingresos')->where('id', $ingresoId)->increment('penalidad_llaves', $cargo);
                                DB::table('ingresos')->where('id', $ingresoId)->increment('penalidad', $cargo);
                            }
                        } else {
                            DB::table('ingresos')->where('id', $ingresoId)->increment('llaves_devueltas');
                        }
                        DB::table('llave_asignaciones')->where('id', $a->id)->update(['resuelta_at' => now(), 'resuelta_por' => $actor, 'resolucion' => $tipo === 'PERDIDA' ? 'PERDIDA' : 'DEVUELTA']);
                        self::evento($tipo, $actor, ['llave_id' => $a->llave_id, 'asignacion_id' => $a->id, 'ingreso_id' => $ingresoId, 'cliente_id' => $i['cliente_id'], 'observaciones' => $nota, 'penalidad' => $cargo, 'cobro_bloqueado' => $bloqueado]);
                    }
                }
            }
            // La incidencia bloquea únicamente el cargo posterior, no la resolución física de la visita.
            self::finalizarSiCorresponde($ingresoId);
            $result = ['estado' => DB::table('ingresos')->where('id', $ingresoId)->value('estado'), 'ingreso_id' => $ingresoId, 'cobro_bloqueado' => $bloqueado, 'llaves_devueltas' => (int) DB::table('ingresos')->where('id', $ingresoId)->value('llaves_devueltas')];
            DB::table('ingreso_operaciones')->insert(['ingreso_id' => $ingresoId, 'clave' => $clave, 'tipo' => $tipo, 'cantidad' => count($ids) ?: $cantidad, 'resultado' => $result['llaves_devueltas'], 'usuario_id' => $actor, 'solicitud_hash' => $hash, 'respuesta' => json_encode($result)]);

            return $result;
        }, 3);
    }
}
