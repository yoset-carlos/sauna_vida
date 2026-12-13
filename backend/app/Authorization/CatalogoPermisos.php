<?php

namespace App\Authorization;

use App\Enums\Permiso;

final class CatalogoPermisos
{
    /** @return array<string, array{nombre: string, modulo: string, tipo: string}> */
    public function todos(): array
    {
        $catalogo = config('permisos');
        $codigos = array_map(fn (Permiso $permiso) => $permiso->value, Permiso::cases());
        if (count($catalogo) !== count($codigos) || array_diff(array_keys($catalogo), $codigos)) {
            throw new \LogicException('El catálogo y el enum de permisos no coinciden.');
        }
        return $catalogo;
    }

    /** @return list<string> */
    public function codigos(?string $tipo = null): array
    {
        return array_keys(array_filter($this->todos(), fn (array $permiso) => $tipo === null || $permiso['tipo'] === $tipo));
    }

    public function conocido(string $codigo): bool
    {
        return Permiso::tryFrom($codigo) !== null;
    }
}
