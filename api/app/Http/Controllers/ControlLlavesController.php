<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\ControlLlaves as Llaves;
use App\Support\Legacy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ControlLlavesController extends Controller
{
    public function config()
    {
        $actor = Llaves::actor();
        $c = Llaves::configuracion();
        $c['permisos'] = [];
        foreach (['ADMIN', 'PERDIDA', 'RECUPERACION', 'HISTORIAL'] as $p) {
            try {
                Llaves::actor($p);
                $c['permisos'][] = $p;
            } catch (ApiException $e) {
                if ($e->status !== 403) {
                    throw $e;
                }
            }
        }

        return Legacy::success($c);
    }

    public function guardarConfig(Request $r)
    {
        $actor = Llaves::actor('ADMIN');
        $p = $r->json()->all();
        if (! in_array($p['modalidad'] ?? null, ['CANTIDAD', 'NUMERACION'], true)) {
            throw ApiException::make('Seleccione una modalidad válida', 422);
        }
        $activo = $p['penalidad_activa'] ?? false;
        if (! is_bool($activo)) {
            throw ApiException::make('Configuración de penalidad inválida', 422);
        }
        $importe = $p['penalidad_importe'] ?? null;
        if ($activo && (! is_numeric($importe) || ! is_finite((float) $importe) || (float) $importe <= 0 || (float) $importe > 99999999.99 || round((float) $importe, 2) != (float) $importe)) {
            throw ApiException::make('Indique el importe de la penalidad, mayor a cero y con hasta dos decimales', 422);
        }

        return Legacy::success(DB::transaction(function () use ($p, $actor, $activo, $importe) {
            $c = Llaves::configuracion(true);
            if ((int) ($p['version'] ?? 0) !== $c['version']) {
                throw ApiException::make('La configuración cambió; vuelva a cargarla', 409);
            }
            if ($p['modalidad'] !== $c['modalidad']) {
                // Los anulados históricos por cantidad se conservan sin fingir devoluciones.
                if (DB::table('ingresos')->whereIn('estado', ['ACTIVO', 'PENDIENTE_PAGO', 'PENDIENTE_DEVOLUCION'])->exists()
                    || DB::table('llave_asignaciones')->whereNull('resuelta_at')->exists()
                    || DB::table('ingresos')->where(fn ($q) => $q->whereNotIn('estado', ['ANULADO', 'CANCELADO'])->orWhereNotNull('control_llaves_version'))->whereColumn('llaves_entregadas', '>', 'llaves_devueltas')->where('modalidad_llaves', 'CANTIDAD')->exists()) {
                    throw ApiException::make('Cierre las cuentas y resuelva las devoluciones pendientes antes de cambiar de modalidad', 409);
                }
            }
            DB::table('control_llaves')->where('id', 1)->update(['modalidad' => $p['modalidad'], 'version' => $c['version'] + 1, 'penalidad_activa' => $activo, 'penalidad_importe' => $activo ? $importe : null]);
            Llaves::evento('CONFIGURACION', $actor, ['observaciones' => json_encode(['anterior' => $c, 'nuevo' => $p])]);

            return Llaves::configuracion();
        }, 3));
    }

    public function catalogo(Request $r)
    {
        Llaves::actor();
        if (Llaves::configuracion()['modalidad'] !== 'NUMERACION') {
            throw ApiException::make('El catálogo está disponible en modalidad numerada', 409);
        }
        $q = DB::table('llaves as l')->leftJoin('llave_asignaciones as a', 'a.llave_activa', '=', 'l.id')
            ->select('l.*', 'a.ingreso_id')->selectRaw("CASE WHEN l.estado_operativo <> 'ACTIVA' THEN l.estado_operativo WHEN a.id IS NOT NULL THEN 'OCUPADA' ELSE 'DISPONIBLE' END disponibilidad");
        $busca = trim((string) $r->query('buscar', ''));
        if (mb_strlen($busca) > 32) {
            throw ApiException::make('Búsqueda demasiado extensa', 422);
        }
        if ($busca !== '') {
            $q->whereRaw("l.codigo LIKE ? ESCAPE '!'", [str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtoupper($busca)).'%']);
        }

        return Legacy::success($q->orderBy('l.codigo')->paginate(50));
    }

    public function crear(Request $r)
    {
        $actor = Llaves::actor('ADMIN');
        $p = $r->json()->all();
        $codes = [];
        if (isset($p['codigo'])) {
            $codes = [mb_strtoupper(trim((string) $p['codigo']))];
        } else {
            $inicio = filter_var($p['desde'] ?? null, FILTER_VALIDATE_INT);
            $fin = filter_var($p['hasta'] ?? null, FILTER_VALIDATE_INT);
            $ancho = filter_var($p['ceros'] ?? 2, FILTER_VALIDATE_INT);
            if ($inicio === false || $fin === false || $ancho === false || $inicio < 0 || $fin < $inicio || $fin - $inicio >= 500 || $fin > 99999999 || $ancho < 1 || $ancho > 8) {
                throw ApiException::make('El rango debe contener entre 1 y 500 llaves; ancho de 1 a 8', 422);
            }
            for ($i = $inicio; $i <= $fin; $i++) {
                $codes[] = mb_strtoupper(trim((string) ($p['prefijo'] ?? ''))).str_pad((string) $i, $ancho, '0', STR_PAD_LEFT);
            }
        }
        foreach ($codes as $code) {
            if (! preg_match('/^[A-Z0-9][A-Z0-9-]{0,31}$/', $code)) {
                throw ApiException::make('Use códigos de hasta 32 letras, números o guiones', 422);
            }
        }

        return Legacy::success(DB::transaction(function () use ($codes, $actor, $p) {
            Llaves::configuracion(true);
            $duplicados = DB::table('llaves')->whereIn('codigo', $codes)->pluck('codigo')->all();
            if ($duplicados) {
                throw ApiException::make('Códigos ya registrados: '.implode(', ', array_slice($duplicados, 0, 10)), 409);
            }
            if (! empty($p['vista_previa'])) {
                return ['codigos' => $codes, 'cantidad' => count($codes)];
            }
            DB::table('llaves')->insert(array_map(fn ($c) => ['codigo' => $c], $codes));
            Llaves::evento('CATALOGO_ALTA', $actor, ['observaciones' => json_encode($codes)]);

            return ['codigos' => $codes, 'cantidad' => count($codes)];
        }, 3), 201);
    }

    public function estado(Request $r)
    {
        $p = $r->json()->all();
        $estado = $p['estado_operativo'] ?? '';
        $actor = Llaves::actor($estado === 'ACTIVA' ? 'RECUPERACION' : 'ADMIN');
        if (! in_array($estado, ['ACTIVA', 'MANTENIMIENTO', 'DESACTIVADA'], true)) {
            throw ApiException::make('Estado operativo inválido; registre pérdidas desde la cuenta', 422);
        }
        $nota = trim((string) ($p['observaciones'] ?? ''));
        if ($nota === '' || mb_strlen($nota) > 2000) {
            throw ApiException::make('Indique el motivo de la operación (hasta 2000 caracteres)', 422);
        }

        return Legacy::success(DB::transaction(function () use ($p, $estado, $actor, $nota) {
            Llaves::configuracion(true);
            $l = DB::table('llaves')->where('id', $p['llave_id'] ?? 0)->lockForUpdate()->first();
            if (! $l) {
                throw ApiException::make('Llave no encontrada', 404);
            }
            if (DB::table('llave_asignaciones')->where('llave_activa', $l->id)->exists()) {
                throw ApiException::make('Devuelva o registre la pérdida antes de cambiar el estado de una llave ocupada', 409);
            }
            DB::table('llaves')->where('id', $l->id)->update(['estado_operativo' => $estado]);
            Llaves::evento($l->estado_operativo === 'PERDIDA' ? 'RECUPERACION' : 'ESTADO', $actor, ['llave_id' => $l->id, 'observaciones' => $l->estado_operativo.' → '.$estado.': '.$nota]);

            return ['id' => $l->id, 'estado_operativo' => $estado];
        }, 3));
    }

    public function historial(Request $r)
    {
        Llaves::actor('HISTORIAL');
        $id = filter_var($r->query('llave_id'), FILTER_VALIDATE_INT);
        if (! $id) {
            throw ApiException::make('Seleccione una llave', 422);
        }

        return Legacy::success(DB::table('llave_eventos')->where('llave_id', $id)->orderByDesc('id')->paginate(50));
    }

    public function asignaciones(Request $r)
    {
        Llaves::actor();
        $id = filter_var($r->query('ingreso_id'), FILTER_VALIDATE_INT);
        if (! $id || ! DB::table('ingresos')->where('id', $id)->exists()) {
            throw ApiException::make('Cuenta no encontrada', 404);
        }

        return Legacy::success(DB::table('llave_asignaciones')->where('ingreso_id', $id)->orderBy('id')->get());
    }

    public function leerPermisos(Request $r)
    {
        Llaves::actor('ADMIN');

        return Legacy::success(DB::table('llave_permisos')->where('usuario_id', (int) $r->query('usuario_id'))->pluck('permiso'));
    }

    public function permisos(Request $r)
    {
        $actor = Llaves::actor('ADMIN');
        $p = $r->json()->all();
        $id = filter_var($p['usuario_id'] ?? null, FILTER_VALIDATE_INT);
        $permisos = $p['permisos'] ?? [];
        if (! $id || ! DB::table('usuarios')->where('id', $id)->exists() || ! is_array($permisos) || array_diff($permisos, ['PERDIDA', 'RECUPERACION', 'HISTORIAL'])) {
            throw ApiException::make('Usuario o permisos inválidos', 422);
        }

        return Legacy::success(DB::transaction(function () use ($id, $permisos, $actor) {
            Llaves::configuracion(true);
            DB::table('llave_permisos')->where('usuario_id', $id)->delete();
            foreach (array_unique($permisos) as $p) {
                DB::table('llave_permisos')->insert(['usuario_id' => $id, 'permiso' => $p]);
            }
            Llaves::evento('PERMISOS', $actor, ['observaciones' => json_encode(['usuario_id' => $id, 'permisos' => $permisos])]);

            return ['usuario_id' => $id, 'permisos' => $permisos];
        }, 3));
    }

    public function entregar(Request $r)
    {
        return Legacy::success(Llaves::operar($r->json()->all(), 'ENTREGA'));
    }

    public function devolver(Request $r)
    {
        return Legacy::success(Llaves::operar($r->json()->all(), 'DEVOLUCION'));
    }

    public function perdida(Request $r)
    {
        return Legacy::success(Llaves::operar($r->json()->all(), 'PERDIDA'));
    }
}
