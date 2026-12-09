<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Support\Facades\Schema;

final class Anticipos
{
    /** @return array{efectivo: float, yape: float} */
    public static function porSesion(int $sesionId): array
    {
        // Permite consultar una instalación anterior antes de aplicar la migración;
        // registrar anticipos nuevos exige la tabla y falla si aún no existe.
        if (!Schema::hasTable('ingreso_anticipos')) return ['efectivo' => 0.0, 'yape' => 0.0];
        $fila = Db::one('SELECT COALESCE(SUM(efectivo), 0) efectivo, COALESCE(SUM(yape), 0) yape FROM ingreso_anticipos WHERE sesion_caja_id = ? AND anulado = 0', [$sesionId]);
        return ['efectivo' => (float) $fila['efectivo'], 'yape' => (float) $fila['yape']];
    }

    public static function importeCobradoSql(): string
    {
        if (!Schema::hasTable('ingreso_anticipos')) return 'total';
        return "CASE WHEN EXISTS (SELECT 1 FROM ingresos i WHERE i.id = boletas.ingreso_id AND i.pagos_separados = 1) THEN COALESCE(monto_efectivo, 0) + COALESCE(monto_yape, 0) ELSE total END";
    }
}
