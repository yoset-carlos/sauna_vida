<?php

namespace App\Actions\Inventario;

use App\Models\Producto;
use App\Models\Servicio;
use App\Models\User;
use App\Services\AuditoriaOperativa;
use App\Services\InventarioCostoService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class ConservarCatalogo
{
    public function __construct(private AuditoriaOperativa $auditoria) {}

    public function establecerActivo(User $actor, string $tipo, int $id, bool $activo, string $motivo): Producto|Servicio
    {
        return DB::transaction(function () use ($actor, $tipo, $id, $activo, $motivo) {
            $clase = $tipo === 'servicio' ? Servicio::class : Producto::class;
            $item = $clase::whereKey($id)->lockForUpdate()->firstOrFail();
            Gate::forUser($actor)->authorize($activo ? 'reactivar' : 'desactivar', $item);
            $antes = $item->only(['id', 'nombre', 'activo']);
            $item->forceFill(['activo' => $activo])->save();
            $this->auditoria->registrar($actor, $tipo, $id, $activo ? 'reactivar' : 'desactivar', $antes, $item->only(['id', 'nombre', 'activo']), $motivo);
            return $item;
        });
    }

    public function convertir(User $actor, int $id, array $datos): Producto|Servicio
    {
        return DB::transaction(function () use ($actor, $id, $datos) {
            $desdeServicio = $datos['desde'] === 'servicio';
            $tipoOrigen = $desdeServicio ? 'servicio' : 'producto';
            $tipoDestino = $datos['a'] === 'servicio' ? 'servicio' : 'producto';
            if (($desdeServicio && $tipoDestino === 'servicio') || (!$desdeServicio && $tipoDestino === 'producto')) throw ValidationException::withMessages(['a' => 'Este cambio se realiza mediante edición, no conversión.']);
            $clase = $desdeServicio ? Servicio::class : Producto::class;
            $origen = $clase::whereKey($id)->lockForUpdate()->firstOrFail();
            Gate::forUser($actor)->authorize('convertir', $origen);
            if (!$origen->activo) throw ValidationException::withMessages(['desde' => 'El registro de origen está desactivado.']);
            $campo = $desdeServicio ? 'servicio_id' : 'producto_id';
            $enAtencion = \App\Models\ConsumoVisita::where($campo, $id)->whereHas('visita', fn ($q) => $q->where('estado', 'activo'))->exists();
            if ($enAtencion) throw ValidationException::withMessages(['desde' => 'Termina las visitas que usan este ítem antes de convertirlo.']);
            if (!$desdeServicio && (int) ($origen->inventario?->stock_actual ?? 0) !== 0) throw ValidationException::withMessages(['stock' => 'No se puede descartar stock al convertir. Regulariza las existencias mediante el kardex antes de convertir.']);
            $base = ['nombre' => $datos['nombre'], 'descripcion' => $datos['descripcion'] ?? $origen->descripcion, 'precio' => $datos['precio'], 'activo' => true];
            if ($tipoDestino === 'servicio') {
                $destino = Servicio::create([...$base, 'control_tiempo' => (int) ($datos['duracion_minutos'] ?? 0) > 0, 'duracion_minutos' => (int) ($datos['duracion_minutos'] ?? 0)]);
            } else {
                $destino = Producto::create([...$base, 'categoria' => $datos['categoria'] ?? null, 'es_alquiler' => $datos['a'] === 'alquiler', 'requiere_preparacion' => $datos['requiere_preparacion'] ?? false, 'costo_unitario' => null]);
                \App\Models\Inventario::create(['producto_id' => $destino->id, 'stock_actual' => 0, 'stock_minimo' => 5]);
                if ((int) ($datos['stock_inicial'] ?? 0) > 0) app(InventarioCostoService::class)->registrarEntrada($destino, (int) $datos['stock_inicial'], null, 'inicial', null, null, 'Existencias declaradas en conversión autorizada');
            }
            $origen->forceFill(['activo' => false])->save();
            DB::table('catalogo_conversiones')->insert(['origen_tipo' => $tipoOrigen, 'origen_id' => $id, 'destino_tipo' => $tipoDestino, 'destino_id' => $destino->id, 'usuario_id' => $actor->id, 'created_at' => now()]);
            $this->auditoria->registrar($actor, $tipoOrigen, $id, 'conversion', $origen->only(['id', 'nombre', 'precio']), ['destino_tipo' => $tipoDestino, 'destino_id' => $destino->id], $datos['motivo'] ?? 'Conversión de catálogo conservando todas las referencias históricas');
            return $destino;
        });
    }
}
