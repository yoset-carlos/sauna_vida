<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Visita;
use App\Models\Llave;
use App\Models\Caja;
use App\Services\CajaService;
use App\Models\ConsumoVisita;
use App\Models\Servicio;
use App\Models\Producto;
use App\Models\Alquiler;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;

class ClienteIngresoController extends Controller
{
    protected $cajaService;

    public function __construct(CajaService $cajaService)
    {
        $this->cajaService = $cajaService;
    }

    /**
     * Buscar cliente por DNI
     */
    public function searchByDni($identifier)
    {
        // 1. Intentar buscar por DNI
        $cliente = Cliente::where('dni', $identifier)->first();
        
        // 2. Si no se encuentra por DNI, intentar buscar por Número de Llave (Visita Activa)
        if (!$cliente) {
            $visitaPorLlave = Visita::where('estado', 'activo')
                ->whereHas('llaves', function($q) use ($identifier) {
                    $q->where('numero', $identifier);
                })
                ->with('cliente')
                ->first();

            if ($visitaPorLlave && $visitaPorLlave->cliente) {
                return response()->json([
                    'cliente' => $visitaPorLlave->cliente,
                    'visita_activa' => true,
                    'message' => 'Cliente hallado por Llave #' . $identifier,
                    'origen' => 'llave'
                ]);
            }

            // 3. No existe localmente, intentar con Factiliza (solo si parece un DNI)
            if (strlen($identifier) >= 8) {
                try {
                    $token = env('FACTILIZA_TOKEN');
                    $url = env('FACTILIZA_URL') . $identifier;
                    
                    $response = \Illuminate\Support\Facades\Http::withToken($token)
                        ->withoutVerifying()
                        ->get($url);

                    if ($response->successful()) {
                        $apiData = $response->json();
                        $data = $apiData['data'] ?? $apiData;
                        
                        $nombreCompleto = '';
                        if (!empty($data['nombres'] ?? '') && !empty($data['apellido_paterno'] ?? '')) {
                            $nombreCompleto = trim($data['nombres'] . ' ' . ($data['apellido_paterno'] ?? '') . ' ' . ($data['apellido_materno'] ?? ''));
                        } elseif (!empty($data['nombre_completo'] ?? '')) {
                            $parts = explode(',', $data['nombre_completo']);
                            if (count($parts) === 2) {
                                $nombreCompleto = trim($parts[1]) . ' ' . trim($parts[0]);
                            } else {
                                $nombreCompleto = $data['nombre_completo'];
                            }
                        }

                        if (!empty(trim($nombreCompleto))) {
                            return response()->json([
                                'cliente' => ['dni' => $identifier, 'nombre' => $nombreCompleto, 'telefono' => ''],
                                'visita_activa' => false,
                                'origen' => 'api_externa'
                            ]);
                        }
                    }
                } catch (\Exception $e) {
                    \Illuminate\Support\Facades\Log::error("Error API Factiliza: " . $e->getMessage());
                }
            }

            return response()->json(['message' => 'Cliente no encontrado'], 404);
        }

        // Verificar si ya tiene una visita activa
        $visitaActiva = Visita::where('cliente_id', $cliente->id)
            ->where('estado', 'activo')
            ->first();

        if ($visitaActiva) {
            return response()->json([
                'cliente' => $cliente,
                'visita_activa' => true,
                'message' => 'El cliente ya tiene una visita activa con las llaves ' . $visitaActiva->llaves->pluck('numero')->join(', '),
                'origen' => 'local'
            ]);
        }

        return response()->json([
            'cliente' => $cliente,
            'visita_activa' => false,
            'origen' => 'local'
        ]);
    }

    /**
     * Listar llaves disponibles
     */
    public function getLlavesDisponibles()
    {
        $llaves = Llave::where('estado', 'disponible')->get();
        return response()->json($llaves);
    }

    /**
     * Registrar nuevo ingreso (Cliente + Visita)
     */
    public function store(Request $request)
    {
        $request->validate([
            'dni' => 'nullable|string|max:20',
            'nombre' => 'required|string|max:255',
            'llaves_ids' => 'nullable|array',
            'llaves_ids.*' => 'exists:llaves,id',
            'telefono' => 'nullable|string|max:20',
            'cantidad_adultos' => 'required|integer|min:0',
            'cantidad_ninos' => 'required|integer|min:0',
            'monto_pago' => 'nullable|numeric|min:0',
            'medio_pago' => 'nullable|string|in:Efectivo,Yape',
            'is_invitado' => 'nullable|boolean',
            'is_solo_ducha' => 'nullable|boolean',
        ]);

        $cajaActiva = $this->cajaService->getCajaActiva();
        if (!$cajaActiva) {
            return response()->json(['message' => 'No hay una caja abierta. Debe abrir caja antes de registrar ingresos.'], 422);
        }

        return DB::transaction(function () use ($request, $cajaActiva) {
            // 1. Buscar o Crear Cliente
            if (!empty($request->dni)) {
                $cliente = Cliente::updateOrCreate(
                    ['dni' => $request->dni],
                    [
                        'nombre' => $request->nombre,
                        'telefono' => $request->telefono,
                        'estado' => 'activo'
                    ]
                );
            } else {
                // Si no hay DNI, creamos un nuevo cliente siempre
                $cliente = Cliente::create([
                    'nombre' => $request->nombre,
                    'telefono' => $request->telefono,
                    'estado' => 'activo'
                ]);
            }

            // 2. Validar que las llaves sigan disponibles (si se enviaron)
            $llavesIds = $request->llaves_ids ?? [];
            if (!empty($llavesIds)) {
                $llaves = Llave::whereIn('id', $llavesIds)->lockForUpdate()->get();
                foreach ($llaves as $llave) {
                    if ($llave->estado !== 'disponible') {
                        throw new \Exception("La llave {$llave->numero} ya no está disponible.");
                    }
                }
            }

            // 3. Crear la Visita
            $visita = Visita::create([
                'cliente_id' => $cliente->id,
                'caja_id' => $cajaActiva->id,
                'usuario_id' => $request->user()?->id ?? 1,
                'fecha_ingreso' => now(),
                'cantidad_adultos' => $request->cantidad_adultos,
                'cantidad_ninos' => $request->cantidad_ninos,
                'is_invitado' => $request->is_invitado ?? false,
                'monto_total' => 0,
                'monto_pagado' => 0,
                'estado' => 'activo'
            ]);

            // 4. Vincular llaves y cambiar su estado
            if (!empty($llavesIds)) {
                $visita->llaves()->sync($llavesIds);
                Llave::whereIn('id', $llavesIds)->update(['estado' => 'en uso']);
            }

            // 5. Cargo Automático de Entrada (Adultos y Niños)
            $esInvitado = (bool) ($request->is_invitado ?? false);
            $esSoloDucha = (bool) ($request->is_solo_ducha ?? false);
            
            if (!$esSoloDucha) {
                $servicioAdulto = \App\Models\Servicio::firstOrCreate(
                    ['nombre' => 'Entrada Adulto'],
                    ['descripcion' => 'Acceso general adulto', 'precio' => 10.00]
                );

                if ($request->cantidad_adultos > 0) {
                    $precioAdulto = $esInvitado ? 0 : 10.00;
                    ConsumoVisita::create([
                        'visita_id' => $visita->id,
                        'servicio_id' => $servicioAdulto->id,
                        'cantidad' => $request->cantidad_adultos,
                        'precio_unitario' => $precioAdulto,
                        'subtotal' => $precioAdulto * $request->cantidad_adultos,
                        'descripcion' => $esInvitado ? 'Entrada Adulto (Invitado/Cortesía)' : null
                    ]);
                }

                if ($request->cantidad_ninos > 0) {
                    $servicioNino = \App\Models\Servicio::firstOrCreate(
                        ['nombre' => 'Entrada Niño'],
                        ['descripcion' => 'Acceso general niño', 'precio' => 5.00]
                    );
                    
                    $precioNino = $esInvitado ? 0 : 5.00;
                    ConsumoVisita::create([
                        'visita_id' => $visita->id,
                        'servicio_id' => $servicioNino->id,
                        'cantidad' => $request->cantidad_ninos,
                        'precio_unitario' => $precioNino,
                        'subtotal' => $precioNino * $request->cantidad_ninos,
                        'descripcion' => $esInvitado ? 'Entrada Niño (Invitado/Cortesía)' : null
                    ]);
                }
            }

            // 6. Consumos adicionales (si existen)
            if ($request->has('consumos') && is_array($request->consumos)) {
                foreach ($request->consumos as $item) {
                    $precioUnitario = (float) $item['precio'];
                    
                    $estado = 'entregado';
                    if ($item['tipo'] === 'producto') {
                        $producto = Producto::find($item['id']);
                        if ($producto) {
                            if (strcasecmp($producto->categoria, 'Alquiler') === 0) {
                                Alquiler::create([
                                    'cliente_id' => $cliente->id,
                                    'visita_id' => $visita->id,
                                    'producto_id' => $producto->id,
                                    'cantidad' => $item['cantidad'],
                                    'precio_unitario' => $precioUnitario,
                                    'estado' => 'en uso',
                                ]);
                            }
                            if ($producto->requiere_preparacion) {
                                $estado = 'pendiente';
                            }
                        }
                    } else if ($item['tipo'] === 'servicio') {
                        $servicio = Servicio::find($item['id']);
                        if ($servicio && $servicio->control_tiempo) {
                            $estado = 'pendiente';
                        }
                    }

                    ConsumoVisita::create([
                        'visita_id' => $visita->id,
                        'producto_id' => ($item['tipo'] === 'producto') ? $item['id'] : null,
                        'servicio_id' => ($item['tipo'] === 'servicio') ? $item['id'] : null,
                        'cantidad' => $item['cantidad'],
                        'precio_unitario' => $precioUnitario,
                        'subtotal' => $precioUnitario * $item['cantidad'],
                        'estado' => $estado,
                    ]);
                }
            }

            // 7. Registrar Pago Inicial (si aplica)
            if ($request->filled('monto_pago') && $request->monto_pago > 0) {
                $montoPago = (float) $request->monto_pago;
                $medioPago = $request->medio_pago ?? 'Efectivo';

                \App\Models\Pago::create([
                    'cliente_id' => $cliente->id,
                    'caja_id' => $cajaActiva->id,
                    'visita_id' => $visita->id,
                    'monto_total' => $montoPago,
                    'monto_efectivo' => ($medioPago === 'Efectivo') ? $montoPago : 0,
                    'monto_yape' => ($medioPago === 'Yape' || $medioPago === 'Plin') ? $montoPago : 0,
                    'medio_pago' => $medioPago,
                    'estado' => 'completado',
                ]);

                // Registrar movimiento de caja
                \App\Models\MovimientoCaja::create([
                    'caja_id' => $cajaActiva->id,
                    'tipo' => 'ingreso',
                    'monto' => $montoPago,
                    'descripcion' => "PAGO INICIAL: {$cliente->nombre} (Visita #{$visita->id})",
                    'medio_pago' => $medioPago,
                ]);
            }

            return response()->json([
                'message' => 'Ingreso registrado correctamente',
                'cliente' => $cliente,
                'visita' => $visita->load(['llaves', 'consumos']),
            ], 201);
        });
    }
}
