<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alquiler;
use App\Models\Caja;
use App\Models\Cliente;
use App\Models\ConsumoVisita;
use App\Models\Llave;
use App\Models\Producto;
use App\Models\Servicio;
use App\Models\Visita;
use App\Services\CajaService;
use App\Support\ImportesCaja;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ClienteIngresoController extends Controller
{
    /** Tarifas de entrada. Se cobran al margen del precio del catálogo, a propósito. */
    private const PRECIO_ENTRADA_ADULTO = 10.00;

    private const PRECIO_ENTRADA_NINO = 5.00;

    protected $cajaService;

    protected $costoService;

    public function __construct(CajaService $cajaService, \App\Services\InventarioCostoService $costoService)
    {
        $this->cajaService = $cajaService;
        $this->costoService = $costoService;
    }

    /**
     * Buscar cliente por DNI
     */
    public function searchByDni(Request $request, string $identifier)
    {
        $soloDni = $request->query('tipo') === 'dni';
        $esDni = preg_match('/\A[0-9]{8}\z/', $identifier) === 1;
        if ($soloDni && ! $esDni) {
            return response()->json(['message' => 'El DNI debe tener ocho dígitos'], 422);
        }

        // 1. Intentar buscar por DNI
        $cliente = Cliente::where('dni', $identifier)->first();

        // Las consultas generales también admiten números de llave.
        if (! $cliente && ! $soloDni) {
            $visitaPorLlave = Visita::where('estado', 'activo')
                ->whereHas('llaves', function ($q) use ($identifier) {
                    $q->where('numero', $identifier);
                })
                ->with('cliente')
                ->first();

            if ($visitaPorLlave && $visitaPorLlave->cliente) {
                return response()->json([
                    'cliente' => $visitaPorLlave->cliente,
                    'visita_activa' => true,
                    'message' => 'Cliente hallado por Llave #'.$identifier,
                    'origen' => 'llave',
                ]);
            }
        }

        if (! $cliente) {
            if ($esDni) {
                try {
                    $token = config('services.factiliza.token');
                    $url = rtrim((string) config('services.factiliza.url'), '/').'/'.$identifier;

                    $response = \Illuminate\Support\Facades\Http::withToken($token)
                        ->timeout(8)
                        ->get($url);

                    if (! $response->successful() && $response->status() !== 404) {
                        \Illuminate\Support\Facades\Log::warning('Factiliza rechazó la consulta de DNI', ['status' => $response->status()]);

                        return response()->json(['message' => 'No se pudo consultar el DNI en este momento'], 502);
                    }

                    if ($response->successful()) {
                        $apiData = $response->json();
                        $data = $apiData['data'] ?? $apiData;

                        $nombreCompleto = '';
                        if (! empty($data['nombres'] ?? '') && ! empty($data['apellido_paterno'] ?? '')) {
                            $nombreCompleto = trim($data['nombres'].' '.($data['apellido_paterno'] ?? '').' '.($data['apellido_materno'] ?? ''));
                        } elseif (! empty($data['nombre_completo'] ?? '')) {
                            $parts = explode(',', $data['nombre_completo']);
                            if (count($parts) === 2) {
                                $nombreCompleto = trim($parts[1]).' '.trim($parts[0]);
                            } else {
                                $nombreCompleto = $data['nombre_completo'];
                            }
                        }

                        if (! empty(trim($nombreCompleto))) {
                            return response()->json([
                                'cliente' => ['dni' => $identifier, 'nombre' => $nombreCompleto, 'telefono' => ''],
                                'visita_activa' => false,
                                'origen' => 'api_externa',
                            ]);
                        }
                    }
                } catch (\Exception $e) {
                    \Illuminate\Support\Facades\Log::error('Falló la conexión con Factiliza', ['excepcion' => $e::class]);

                    return response()->json(['message' => 'No se pudo consultar el DNI en este momento'], 502);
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
                'message' => 'El cliente ya tiene una visita activa con las llaves '.$visitaActiva->llaves->pluck('numero')->join(', '),
                'origen' => 'local',
            ]);
        }

        return response()->json([
            'cliente' => $cliente,
            'visita_activa' => false,
            'origen' => 'local',
        ]);
    }

    /**
     * Listar llaves disponibles
     */
    public function getLlavesDisponibles()
    {
        // Una llave repuesta recibe un id nuevo. Sin ordenar por el numero visible,
        // por ejemplo la llave 10 terminaba al final del tablero despues de la 205.
        $llaves = Llave::where('estado', 'disponible')
            ->orderBy('numero')
            ->get();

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
            'monto_pago' => 'nullable|min:0|'.ImportesCaja::REGLA,
            // Se aceptan las tres formas del resto del sistema y en cualquier
            // capitalización: la interfaz enviaba 'Efectivo'/'Yape' y funcionaba solo por
            // casualidad (la colación _ci del ENUM no distingue mayúsculas).
            'medio_pago' => 'nullable|string|in:efectivo,yape,mixto,Efectivo,Yape,Mixto',
            'monto_efectivo' => 'nullable|min:0|'.ImportesCaja::REGLA,
            'monto_yape' => 'nullable|min:0|'.ImportesCaja::REGLA,
            'is_invitado' => 'nullable|boolean',
            'motivo_cortesia' => 'nullable|string|min:5|max:500',
            'motivo' => 'nullable|string|min:5|max:500',
            'is_solo_ducha' => 'nullable|boolean',
            // `consumos` no estaba validado y se accedía a sus claves a ciegas.
            'consumos' => 'nullable|array',
            'consumos.*.id' => 'required|integer',
            'consumos.*.tipo' => 'required|in:producto,servicio',
            'consumos.*.cantidad' => 'required|integer|min:1',
            'consumos.*.precio' => 'nullable|numeric|min:0',
        ]);

        $esInvitado = (bool) ($request->is_invitado ?? false);
        $motivoCortesia = trim((string) ($request->input('motivo_cortesia') ?? $request->input('motivo') ?? ''));
        if ($esInvitado) {
            $this->authorize('visitas.autorizar_cortesia');
            if (mb_strlen($motivoCortesia) < 5) {
                return response()->json([
                    'message' => 'Indica el motivo de la cortesía (al menos 5 caracteres).',
                    'errors' => ['motivo_cortesia' => ['Indica el motivo de la cortesía (al menos 5 caracteres).']],
                ], 422);
            }
        }
        if (! empty($request->consumos)) {
            $this->authorize('consumos.agregar');
        }
        if ($request->filled('monto_pago') && (float) $request->monto_pago > 0) {
            $this->authorize('cobros.registrar');
        }

        $cajaActiva = $this->cajaService->getCajaActiva();
        if (! $cajaActiva) {
            return response()->json(['message' => 'No hay una caja abierta. Debe abrir caja antes de registrar ingresos.'], 422);
        }

        return DB::transaction(function () use ($request, $cajaActiva, $esInvitado, $motivoCortesia) {
            if (! $this->cajaService->bloquearCajaAbierta($cajaActiva->id)) {
                return response()->json(['message' => 'La caja se cerró. El ingreso no se registró.'], 422);
            }

            $cliente = $this->resolverTitularDelIngreso($request);

            // 2. Validar que las llaves sigan disponibles (si se enviaron)
            $llavesIds = $request->llaves_ids ?? [];
            if (! empty($llavesIds)) {
                $llaves = Llave::whereIn('id', $llavesIds)->lockForUpdate()->get();
                foreach ($llaves as $llave) {
                    if ($llave->estado !== 'disponible') {
                        // Excepción tipada: una \Exception genérica dentro de la
                        // transacción salía como 500 y recepción veía un error crudo en
                        // vez del mensaje.
                        throw new \Illuminate\Validation\ValidationException(
                            validator([], []),
                            response()->json([
                                'message' => "La llave {$llave->numero} ya no está disponible.",
                                'errors' => ['llaves_ids' => ["La llave {$llave->numero} ya no está disponible."]],
                            ], 422)
                        );
                    }
                }
            }

            // 3. Crear la Visita
            //
            // Aquí se pasaban cuatro campos que NO existen en la tabla `visitas`
            // (`usuario_id`, `fecha_ingreso`, `monto_total`, `monto_pagado`) y que
            // tampoco están en $fillable, así que Eloquent los descartaba en silencio:
            // no había forma de saber qué recepcionista registró cada visita.
            // `usuario_id` ya existe (migración add_usuario_id_a_visitas) y sí se guarda;
            // el total y lo pagado se recalculan con withSum, no se almacenan.
            $visita = Visita::create([
                'cliente_id' => $cliente->id,
                'caja_id' => $cajaActiva->id,
                'usuario_id' => $request->user()?->id,
                'fecha_entrada' => now(),
                'cantidad_adultos' => $request->cantidad_adultos,
                'cantidad_ninos' => $request->cantidad_ninos,
                'is_invitado' => $request->is_invitado ?? false,
                'estado' => 'activo',
            ]);

            // 4. Vincular llaves y cambiar su estado
            if (! empty($llavesIds)) {
                $visita->llaves()->sync($llavesIds);
                Llave::whereIn('id', $llavesIds)->update(['estado' => 'en uso']);
            }

            // 5. Cargo Automático de Entrada (Adultos y Niños)
            $esSoloDucha = (bool) ($request->is_solo_ducha ?? false);

            if (! $esSoloDucha) {
                $servicioAdulto = \App\Models\Servicio::firstOrCreate(
                    ['nombre' => 'Entrada Adulto'],
                    ['descripcion' => 'Acceso general adulto', 'precio' => 10.00]
                );

                if ($request->cantidad_adultos > 0) {
                    $precioAdulto = $esInvitado ? 0 : self::PRECIO_ENTRADA_ADULTO;
                    ConsumoVisita::create([
                        'visita_id' => $visita->id,
                        'servicio_id' => $servicioAdulto->id,
                        'cantidad' => $request->cantidad_adultos,
                        'precio_unitario' => $precioAdulto,
                        'subtotal' => $precioAdulto * $request->cantidad_adultos,
                        'descripcion' => $esInvitado ? 'Entrada Adulto (Invitado/Cortesía)' : null,
                    ]);
                }

                if ($request->cantidad_ninos > 0) {
                    $servicioNino = \App\Models\Servicio::firstOrCreate(
                        ['nombre' => 'Entrada Niño'],
                        ['descripcion' => 'Acceso general niño', 'precio' => 5.00]
                    );

                    $precioNino = $esInvitado ? 0 : self::PRECIO_ENTRADA_NINO;
                    ConsumoVisita::create([
                        'visita_id' => $visita->id,
                        'servicio_id' => $servicioNino->id,
                        'cantidad' => $request->cantidad_ninos,
                        'precio_unitario' => $precioNino,
                        'subtotal' => $precioNino * $request->cantidad_ninos,
                        'descripcion' => $esInvitado ? 'Entrada Niño (Invitado/Cortesía)' : null,
                    ]);
                }

                if ($esInvitado) {
                    $importeCortesia = ($request->cantidad_adultos * self::PRECIO_ENTRADA_ADULTO)
                        + ($request->cantidad_ninos * self::PRECIO_ENTRADA_NINO);
                    app(\App\Actions\Visitas\RegistrarCondonacion::class)->ejecutar(
                        $request->user(),
                        $visita,
                        (float) $importeCortesia,
                        $motivoCortesia,
                        'cortesia'
                    );
                }
            }

            // 6. Consumos adicionales (si existen)
            //
            // El precio se toma siempre del catálogo del servidor (nunca del payload del
            // cliente), igual que en ConsumoController::store().
            if ($request->has('consumos') && is_array($request->consumos)) {
                foreach ($request->consumos as $item) {
                    $cantidad = (int) $item['cantidad'];

                    $estado = 'entregado';
                    $costoUnitario = null;
                    $producto = null;
                    $precioUnitario = 0.0;

                    if ($item['tipo'] === 'producto') {
                        $producto = Producto::where('activo', true)->findOrFail($item['id']);
                        $precioUnitario = (float) $producto->precio;
                        $costoUnitario = $producto->costo_unitario;

                        if ($producto->esAlquiler()) {
                            $this->authorize('alquileres.registrar');
                            Alquiler::create([
                                'cliente_id' => $cliente->id,
                                'visita_id' => $visita->id,
                                'producto_id' => $producto->id,
                                'cantidad' => $cantidad,
                                'precio_unitario' => $precioUnitario,
                                'estado' => 'en uso',
                            ]);
                        }
                        if ($producto->requiere_preparacion) {
                            $estado = 'pendiente';
                        }
                    } elseif ($item['tipo'] === 'servicio') {
                        $servicio = Servicio::where('activo', true)->findOrFail($item['id']);
                        $precioUnitario = (float) $servicio->precio;
                        if ($servicio->control_tiempo) {
                            $estado = 'pendiente';
                        }
                    }

                    $consumo = ConsumoVisita::create([
                        'visita_id' => $visita->id,
                        'producto_id' => ($item['tipo'] === 'producto') ? $item['id'] : null,
                        'servicio_id' => ($item['tipo'] === 'servicio') ? $item['id'] : null,
                        'cantidad' => $cantidad,
                        'precio_unitario' => $precioUnitario,
                        'costo_unitario' => $costoUnitario,
                        'subtotal' => $precioUnitario * $cantidad,
                        'estado' => $estado,
                    ]);

                    // Los productos de preparación no llevan existencias (stock infinito),
                    // así que salen del kardex pero igual se les congela el costo arriba.
                    if ($producto && $this->costoService->llevaStock($producto)) {
                        $this->costoService->registrarSalida(
                            $producto,
                            $cantidad,
                            'consumo',
                            'consumo_visita',
                            $consumo->id,
                            "Consumo cargado en el ingreso de la visita #{$visita->id}"
                        );
                    }
                }
            }

            // 7. Registrar Pago Inicial (si aplica)
            //
            // Delega el reparto en las mismas reglas que PagoController y, sobre todo,
            // enlaza el movimiento con `pago_id`. Sin ese enlace el movimiento entraba en
            // el tramo de "manuales" de CajaService::obtenerResumen() mientras su Pago
            // entraba en el de "pagos": el mismo dinero se listaba dos veces, y la copia
            // manual llegaba marcada como editable y borrable.
            if ($request->filled('monto_pago') && $request->monto_pago > 0) {
                $this->registrarPagoInicial($request, $cliente, $visita, $cajaActiva);
            }

            return response()->json([
                'message' => 'Ingreso registrado correctamente',
                'cliente' => $cliente,
                'visita' => $visita->load(['llaves', 'consumos']),
            ], 201);
        }, 3);
    }

    private function resolverTitularDelIngreso(Request $request): Cliente
    {
        if (empty($request->dni)) {
            $this->authorize('clientes.registrar');

            return Cliente::create([
                'nombre' => $request->nombre,
                'telefono' => $request->telefono,
                'estado' => 'activo',
            ]);
        }

        // El bloqueo del titular se conserva hasta registrar la visita y sus cargos.
        $titulares = Cliente::where('dni', $request->dni);
        $cliente = (clone $titulares)->lockForUpdate()->first();
        if (! $cliente) {
            $this->authorize('clientes.registrar');
            try {
                return Cliente::create([
                    'dni' => $request->dni,
                    'nombre' => $request->nombre,
                    'telefono' => $request->telefono,
                    'estado' => 'activo',
                ]);
            } catch (UniqueConstraintViolationException $exception) {
                // Otro terminal pudo crear el DNI antes del INSERT en esta transacción.
                $cliente = (clone $titulares)->lockForUpdate()->first();
                if (! $cliente) {
                    throw $exception;
                }
            }
        }

        $visitaActiva = $cliente->visitas()->where('estado', 'activo')
            ->orderByDesc('id')->lockForUpdate()->first(['id']);
        if ($visitaActiva) {
            throw new HttpResponseException(response()->json([
                'message' => 'El titular ya tiene una visita activa. Agrega a los nuevos integrantes a esa cuenta.',
                'visita_id' => $visitaActiva->id,
            ], 409));
        }

        if ($cliente->estado === 'inactivo') {
            $this->authorize('reactivar', $cliente);
            $cliente->update(['estado' => 'activo']);
        }
        $cambiaNombre = trim((string) $request->nombre) !== trim((string) $cliente->nombre);
        $cambiaTelefono = $request->filled('telefono') && trim((string) $request->telefono) !== trim((string) $cliente->telefono);
        if ($cambiaNombre || $cambiaTelefono) {
            $this->authorize('actualizar', $cliente);
            $cliente->update([
                'nombre' => $request->nombre,
                'telefono' => $request->filled('telefono') ? $request->telefono : $cliente->telefono,
            ]);
        }

        return $cliente;
    }

    /**
     * El adelanto que se cobra al entrar. Es un pago como cualquier otro: mismo reparto,
     * mismo enlace `pago_id` y mismo trato en el arqueo.
     */
    private function registrarPagoInicial(Request $request, Cliente $cliente, Visita $visita, Caja $caja): void
    {
        $montoPago = (float) $request->monto_pago;
        $medioPago = strtolower($request->medio_pago ?? 'efectivo');

        if ($medioPago === 'mixto') {
            $efectivo = (float) $request->monto_efectivo;
            $yape = (float) $request->monto_yape;

            if (! ImportesCaja::coincideDesglose($montoPago, $efectivo, $yape)) {
                $mensaje = 'La suma de efectivo y Yape debe coincidir exactamente con el adelanto.';
                throw new \Illuminate\Validation\ValidationException(
                    validator([], []),
                    response()->json([
                        'message' => $mensaje,
                        'errors' => ['monto_pago' => [$mensaje]],
                    ], 422)
                );
            }
        } else {
            $efectivo = $medioPago === 'efectivo' ? $montoPago : 0.0;
            $yape = $medioPago === 'yape' ? $montoPago : 0.0;
        }

        $pago = \App\Models\Pago::create([
            'cliente_id' => $cliente->id,
            'caja_id' => $caja->id,
            'visita_id' => $visita->id,
            'monto_total' => $montoPago,
            'monto_efectivo' => $efectivo,
            'monto_yape' => $yape,
            'medio_pago' => $medioPago,
            'estado' => 'completado',
        ]);

        \App\Models\MovimientoCaja::create([
            'caja_id' => $caja->id,
            'usuario_id' => $request->user()?->id,
            'pago_id' => $pago->id,
            'tipo' => 'ingreso',
            'monto' => $montoPago,
            'descripcion' => "PAGO INICIAL: {$cliente->nombre} (Visita #{$visita->id})",
            'medio_pago' => $medioPago,
            'monto_efectivo' => $medioPago === 'yape' ? null : $efectivo,
            'monto_yape' => $medioPago === 'efectivo' ? null : $yape,
        ]);
    }
}
