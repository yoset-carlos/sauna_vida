<?php

declare(strict_types=1);

namespace App\Support;

final class CorrelativoIngreso
{
    public static function siguiente(?int $anio = null): string
    {
        $anio ??= (int) now('America/Lima')->format('Y');
        Db::run("INSERT INTO ingreso_correlativos (serie,anio,ultimo) VALUES ('ING',?,0) ON DUPLICATE KEY UPDATE ultimo=ultimo", [$anio]);
        $ultimo = (int) Db::col("SELECT ultimo FROM ingreso_correlativos WHERE serie='ING' AND anio=? FOR UPDATE", [$anio]);
        if ($ultimo >= 9999999999) {
            throw new \RuntimeException('Correlativo fuera del formato admitido');
        }
        Db::run("UPDATE ingreso_correlativos SET ultimo=? WHERE serie='ING' AND anio=?", [$ultimo + 1, $anio]);

        return 'ING-'.$anio.'-'.str_pad((string) ($ultimo + 1), 5, '0', STR_PAD_LEFT);
    }
}
