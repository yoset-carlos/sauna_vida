<?php

namespace App\Http\Resources;

use App\Authorization\PermisosEfectivos;
use App\Enums\RolUsuario;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UsuarioResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'name' => $this->name, 'username' => $this->username,
            'rol' => RolUsuario::normalizar($this->rol)?->value ?? $this->rol,
            'deleted_at' => $this->deleted_at,
            'permissions' => app(PermisosEfectivos::class)->para($this->resource),
        ];
    }
}
