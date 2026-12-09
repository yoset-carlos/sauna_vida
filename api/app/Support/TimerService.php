<?php

declare(strict_types=1);

namespace App\Support;

use Throwable;

/**
 * Temporizadores de los servicios de sauna.
 *
 * Port 1:1 de `App\Services\TimerService`. Vive en `App\Support` y NO en
 * `App\Services` a propósito: la raíz PSR-4 `App\` apunta a `app/` **y** a
 * `legacy/src/`, así que una clase con el mismo nombre completo que la legacy
 * quedaría en sombra —el autoloader resolvería una de las dos, en silencio— y el
 * harness A/B no podría detectarlo, porque el respaldo sería justo el código con
 * el que se compara. Ya pasó una vez con FactilizaService.
 *
 * Dos comportamientos del original que se conservan:
 *
 *   - `extenderTiempo()` recibe `$costoExtra` y **lo ignora**: las extensiones de
 *     tiempo no se cobran (landmine D-9). Devuelve `true` aunque el UPDATE no
 *     afecte a ninguna fila, así que extender un temporizador inexistente
 *     responde «Tiempo extendido correctamente».
 *   - El cálculo de lo que queda mezcla los dos relojes: `hora_fin_estimada` la
 *     escribe MySQL con `NOW()` y la diferencia la calcula PHP con `time()`. Solo
 *     coinciden si la zona horaria de ambos es la misma; de ahí que
 *     `config/database.php` fije `-05:00` y `config/app.php`, `America/Lima`.
 */
final class TimerService
{
    /** @return array<string, mixed>|null */
    public static function getTimerStatus(int $consumoId): ?array
    {
        $timer = Db::one('
            SELECT sa.*, p.nombre as producto_nombre, cli.nombre_completo as cliente_nombre, r.nombre as recurso_nombre
            FROM servicios_activos sa
            JOIN consumos c ON sa.consumo_id = c.id
            JOIN productos p ON c.producto_id = p.id
            JOIN ingresos i ON sa.ingreso_id = i.id
            LEFT JOIN clientes cli ON i.cliente_id = cli.id
            LEFT JOIN recursos r ON sa.recurso_id = r.id
            WHERE sa.consumo_id = ?
        ', [$consumoId]);

        return $timer ? self::formatTimer($timer) : null;
    }

    /** @param array<string, mixed> $timer @return array<string, mixed> */
    private static function formatTimer(array $timer): array
    {

        $estado = $timer['estado'] ?? 'EN_CURSO';
        $minutosRestantes = 0;
        $segundosRestantes = 0;
        $vencido = false;

        if ($estado === 'PENDIENTE') {
            // Un servicio que aún no ha arrancado muestra su duración íntegra.
            $minutosRestantes = (int) $timer['duracion_original'];
            $segundosRestantes = $minutosRestantes * 60;
        } else {
            $ahora = time();
            $fin = strtotime((string) $timer['hora_fin_estimada']);
            $segundosRestantes = $fin - $ahora;
            $minutosRestantes = ceil($segundosRestantes / 60);
            $vencido = $segundosRestantes <= 0;
        }

        return [
            // El JOIN con recursos es LEFT, así que un servicio sin recurso cae en
            // el nombre del producto. Y `producto_nombre` puede acabar siendo el
            // nombre del RECURSO: el frontend muestra esta clave tal cual.
            'id'                 => $timer['id'],
            'consumo_id'         => $timer['consumo_id'],
            'producto_nombre'    => $timer['recurso_nombre'] ?? $timer['producto_nombre'],
            'cliente_nombre'     => $timer['cliente_nombre'] ?? 'Cliente Casual',
            'hora_inicio'        => $timer['hora_inicio'],
            'hora_fin_estimada'  => $timer['hora_fin_estimada'],
            'segundos_restantes' => max(0, $segundosRestantes),
            'minutos_restantes'  => (int) max(0, $minutosRestantes),
            'vencido'            => $vencido,
            'estado'             => $estado,
            // Los umbrales se evalúan sobre los minutos SIN recortar a cero, por
            // eso el `> 5` y el `> 0`: un temporizador vencido no debe pintarse
            // como alerta roja permanente.
            'alerta_amarilla'    => $estado !== 'PENDIENTE' && $minutosRestantes <= 10 && $minutosRestantes > 5,
            'alerta_roja'        => $estado !== 'PENDIENTE' && $minutosRestantes <= 5 && $minutosRestantes > 0,
        ];
    }

    /** @return array<int, array<string, mixed>> */
    public static function getActiveTimersByIngreso(int $ingresoId): array
    {
        return self::listarTimers('sa.ingreso_id = ? AND sa.estado != \'FINALIZADO\'', [$ingresoId]);
    }

    /** @return array<int, array<string, mixed>> */
    public static function getAllActiveTimers(): array
    {
        return self::listarTimers("sa.estado != 'FINALIZADO'");
    }

    /** @return array<int, array<string, mixed>> */
    public static function getOperationalTimers(): array
    {
        return self::listarTimers("sa.estado != 'FINALIZADO'", [], true);
    }

    /** @return array<int, array<string, mixed>> */
    private static function listarTimers(string $where, array $bindings = [], bool $operational = false): array
    {
        $rows = Db::all("SELECT sa.*, p.nombre AS producto_nombre, cli.nombre_completo AS cliente_nombre, r.nombre AS recurso_nombre
            FROM servicios_activos sa
            JOIN consumos c ON sa.consumo_id = c.id
            JOIN productos p ON c.producto_id = p.id
            JOIN ingresos i ON sa.ingreso_id = i.id
            LEFT JOIN clientes cli ON i.cliente_id = cli.id
            LEFT JOIN recursos r ON sa.recurso_id = r.id
            WHERE $where ORDER BY sa.id", $bindings);

        $now = time();
        return array_map(static function (array $row) use ($operational, $now): array {
            $timer = self::formatTimer($row);
            if ($operational) {
                $timer['ingreso_id'] = $row['ingreso_id'];
                $timer['servidor_epoch_ms'] = $now * 1000;
                $timer['fin_epoch_ms'] = $row['hora_fin_estimada'] ? strtotime((string) $row['hora_fin_estimada']) * 1000 : null;
                $timer['creado_epoch_ms'] = !empty($row['created_at']) ? strtotime((string) $row['created_at']) * 1000 : null;
            }
            return $timer;
        }, $rows);
    }

    /**
     * Suma minutos al final estimado.
     *
     * `$costoExtra` se recibe y se descarta: ver D-9. El `true` incondicional
     * tampoco distingue entre «se extendió» y «no había nada que extender».
     */
    public static function extenderTiempo(int $consumoId, int $minutosExtra, float $costoExtra): bool
    {
        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($consumoId, $minutosExtra): void {
                Db::run('
                    UPDATE servicios_activos
                    SET hora_fin_estimada = DATE_ADD(hora_fin_estimada, INTERVAL ? MINUTE)
                    WHERE consumo_id = ?
                ', [$minutosExtra, $consumoId]);
            }, 1);

            return true;
        } catch (Throwable $e) {
            report($e);

            return false;
        }
    }
}
