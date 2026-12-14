<?php

namespace App\Support;

final class ImportesCaja
{
    public const MAXIMO = 99_999_999.99;

    public const REGLA = 'numeric|decimal:0,2|max:'.self::MAXIMO;

    public static function coincideDesglose(int|float|string $total, int|float|string $efectivo, int|float|string $yape): bool
    {
        $total = (float) $total;
        if (! is_finite($total) || $total < 0 || $total > self::MAXIMO) {
            return false;
        }

        // Los importes validados y las columnas DECIMAL de caja admiten dos decimales.
        return self::centimos($efectivo) + self::centimos($yape) === self::centimos($total);
    }

    private static function centimos(int|float|string $importe): int
    {
        return (int) round((float) $importe * 100);
    }
}
