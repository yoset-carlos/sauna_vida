<?php

namespace App\Actions\Visitas;

use App\Models\User;
use App\Models\Visita;
use App\Services\AuditoriaOperativa;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class RegistrarCondonacion
{
    /** La transacción y el bloqueo de visita pertenecen a la acción que llama. */
    public function ejecutar(User $actor, Visita $visita, float $importe, string $motivo, string $tipo = 'condonacion'): void
    {
        Gate::forUser($actor)->authorize($tipo === 'cortesia' ? 'visitas.autorizar_cortesia' : 'visitas.condonar_saldo');
        $existente = DB::table('condonaciones_visita')->where('visita_id', $visita->id)->where('tipo', $tipo)->lockForUpdate()->first();
        $antes = $existente ? (array) $existente : [];
        $importeNuevo = round((float) ($existente->importe ?? 0) + $importe, 2);
        DB::table('condonaciones_visita')->updateOrInsert(['visita_id' => $visita->id, 'tipo' => $tipo], ['usuario_id' => $actor->id, 'importe' => $importeNuevo, 'motivo' => $motivo, 'created_at' => now()]);
        app(AuditoriaOperativa::class)->registrar($actor, 'visita', $visita->id, $tipo, $antes, ['importe' => $importeNuevo, 'tipo' => $tipo], $motivo);
        // No crear Pago ni MovimientoCaja: esta cifra nunca fue dinero recibido.
    }
}
