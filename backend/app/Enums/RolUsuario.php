<?php

namespace App\Enums;

enum RolUsuario: string
{
    case Administrador = 'Administrador';
    case Recepcionista = 'Recepcionista';

    public static function normalizar(?string $valor): ?self
    {
        return match (strtolower(trim((string) $valor))) {
            'administrador', 'admin' => self::Administrador,
            'recepcionista' => self::Recepcionista,
            default => null,
        };
    }
}
