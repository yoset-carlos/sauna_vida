<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CorreccionCajaService;
use Illuminate\Http\Request;
use RuntimeException;

/**
 * Correcciones de cobros ya registrados.
 *
 * Reemplaza al "reajuste" que se hacía por `POST /movimientos` con `items_reajuste`.
 * Aquí no se decide nada: toda la lógica y todas las validaciones de negocio están en
 * CorreccionCajaService, que es la única vía.
 */
class CorreccionCajaController extends Controller
{
    public function __construct(private CorreccionCajaService $servicio) {}

    public function store(Request $request)
    {
        $datos = $request->validate([
            'origen_tipo' => 'required|in:pago,venta',
            'origen_id' => 'required|integer',
            'motivo' => 'required|string|max:255',
            'medio_pago_delta' => 'nullable|in:efectivo,yape,mixto',
            'delta_efectivo' => 'required_if:medio_pago_delta,mixto|nullable|numeric',
            'delta_yape' => 'required_if:medio_pago_delta,mixto|nullable|numeric',
            'lineas' => 'required|array|min:1',
            'lineas.*.accion' => 'required|in:anular,ajustar,agregar',
            'lineas.*.id' => 'required|integer',
            'lineas.*.cantidad' => 'required_unless:lineas.*.accion,anular|nullable|integer|min:0',
            // Solo lo usa 'agregar', para saber de qué catálogo sale el id.
            'lineas.*.tipo' => 'nullable|in:producto,servicio',
        ]);

        try {
            $correccion = $this->servicio->aplicar($datos, $request->user()?->id);
        } catch (RuntimeException $e) {
            // Son reglas de negocio, no fallos: el mensaje va tal cual a la pantalla.
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'message' => 'Corrección registrada correctamente',
            'correccion' => $correccion->load('usuario:id,name'),
        ], 201);
    }

    /**
     * Historial de correcciones de un cobro, para desplegarlo en su fila del feed.
     */
    public function index(Request $request)
    {
        $request->validate([
            'origen_tipo' => 'required|in:pago,venta',
            'origen_id' => 'required|integer',
        ]);

        return response()->json(
            $this->servicio->historialDe($request->origen_tipo, (int) $request->origen_id)
        );
    }
}
