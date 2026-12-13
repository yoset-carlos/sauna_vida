<?php

namespace App\Http\Requests\Usuarios;

use App\Authorization\CatalogoPermisos;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class GuardarUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can($this->isMethod('post') ? 'usuarios.crear' : 'usuarios.editar');
    }

    public function rules(): array
    {
        $crear = $this->isMethod('post');
        return [
            'name' => [$crear ? 'required' : 'sometimes', 'required', 'string', 'max:255'],
            'username' => [$crear ? 'required' : 'sometimes', 'required', 'string', 'max:255', Rule::unique('users')->ignore($this->route('id'))],
            'rol' => [$crear ? 'required' : 'sometimes', 'required', Rule::in(['Administrador', 'Recepcionista'])],
            'password' => [$crear ? 'required' : 'sometimes', 'required', 'confirmed', Password::defaults()],
            'permisos' => ['sometimes', 'array'],
            'permisos.*' => ['string', 'distinct', Rule::in(app(CatalogoPermisos::class)->codigos('adicional'))],
            'confirmacion_password' => ['sometimes', 'nullable', 'string', 'max:4096'],
            'motivo' => ['sometimes', 'required', 'string', 'min:5', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'required' => 'El campo :attribute es obligatorio.',
            'username.unique' => 'Ese nombre de usuario ya está en uso.',
            'password.confirmed' => 'Las contraseñas no coinciden.',
            'password.min' => 'La contraseña debe tener al menos 8 caracteres.',
            'rol.in' => 'El rol debe ser Administrador o Recepcionista.',
            'permisos.*.in' => 'Solo puedes elegir permisos adicionales delegables.',
            'permisos.*.distinct' => 'No repitas un permiso.',
        ];
    }
}
