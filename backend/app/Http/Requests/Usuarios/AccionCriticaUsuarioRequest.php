<?php

namespace App\Http\Requests\Usuarios;

use App\Authorization\CatalogoPermisos;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AccionCriticaUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        $capacidad = $this->isMethod('delete') ? 'usuarios.desactivar' : 'usuarios.reactivar';
        return $this->user()->can($capacidad);
    }

    public function rules(): array
    {
        return [
            'confirmacion_password' => ['required', 'string', 'max:4096'],
            'motivo' => ['sometimes', 'required', 'string', 'min:5', 'max:500'],
            'permisos' => [$this->isMethod('delete') ? 'sometimes' : 'present', 'array'],
            'permisos.*' => ['string', 'distinct', Rule::in(app(CatalogoPermisos::class)->codigos('adicional'))],
        ];
    }

    public function messages(): array
    {
        return [
            'confirmacion_password.required' => 'Confirma la acción con tu contraseña actual.',
            'permisos.present' => 'Revisa los permisos antes de reactivar; puedes elegir ninguno.',
            'permisos.*.in' => 'El permiso no es delegable.',
        ];
    }
}
