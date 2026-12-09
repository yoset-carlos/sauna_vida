<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\Actor;
use App\Support\ControlLlaves;
use App\Support\Db;
use App\Support\Legacy;
use App\Support\TarifaColumnas;
use App\Support\TarifasIngreso;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

/**
 * Ingresos transaccionales con tarifas históricas y correlativos anuales.
 * Las cuentas anteriores conservan sus columnas y valores originales.
 */
final class IngresosController extends Controller
{
    // ─────────────────────────────── Tarifas ────────────────────────────────

    /** GET /tarifas */
    public function getTarifas(): JsonResponse
    {
        return Legacy::success(TarifasIngreso::catalogo());
    }

    /** POST /tarifas */
    public function storeTarifa(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['categoria']) || !isset($input['precio'])) {
            throw ApiException::make('Categoría y precio son obligatorios', 422);
        }

        $this->validarTarifa($input);
        try {
            Db::insert('
                INSERT INTO tarifas (categoria, descripcion, precio, edad_minima, edad_maxima, activo)
                VALUES (?, ?, ?, ?, ?, 1)
            ', [
                trim((string) $input['categoria']),
                $input['descripcion'] ?? null,
                (float) $input['precio'],
                isset($input['edad_minima']) && $input['edad_minima'] !== '' ? (int) $input['edad_minima'] : null,
                isset($input['edad_maxima']) && $input['edad_maxima'] !== '' ? (int) $input['edad_maxima'] : null,
            ]);

            // Alta de datos: no se modifica el esquema de ingresos.
            return Legacy::success(['message' => 'Tarifa creada correctamente', 'id' => Db::ultimoId()]);
        } catch (Throwable $e) {
            throw $this->errorDeTarifa($e, 'Error al crear tarifa: ');
        }
    }

    /** POST /tarifas/update */
    public function updateTarifa(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['id']) || empty($input['categoria']) || !isset($input['precio'])) {
            throw ApiException::make('ID, categoría y precio son obligatorios', 422);
        }

        $this->validarTarifa($input);
        try {
            Db::run('
                UPDATE tarifas
                SET categoria = ?, descripcion = ?, precio = ?, edad_minima = ?, edad_maxima = ?, activo = ?
                WHERE id = ?
            ', [
                trim((string) $input['categoria']),
                $input['descripcion'] ?? null,
                (float) $input['precio'],
                isset($input['edad_minima']) && $input['edad_minima'] !== '' ? (int) $input['edad_minima'] : null,
                isset($input['edad_maxima']) && $input['edad_maxima'] !== '' ? (int) $input['edad_maxima'] : null,
                isset($input['activo']) ? (int) $input['activo'] : 1,
                (int) $input['id'],
            ]);



            return Legacy::success(['message' => 'Tarifa actualizada correctamente']);
        } catch (Throwable $e) {
            throw $this->errorDeTarifa($e, 'Error al actualizar tarifa: ');
        }
    }

    /** Desactiva la tarifa, conservando su identidad para los históricos. */
    public function deleteTarifa(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['id'])) {
            throw ApiException::make('ID es obligatorio', 422);
        }

        try {
            Db::run('UPDATE tarifas SET activo=0 WHERE id = ?', [(int) $input['id']]);



            return Legacy::success(['message' => 'Tarifa eliminada correctamente']);
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al eliminar tarifa: ' . Db::mensajeDriver($e), 500);
        }
    }

    /**
     * Traduce un fallo de tarifa al mismo error que emitía el legacy.
     *
     * `tarifas.categoria` es UNIQUE, así que la colisión es un camino real y no
     * teórico. La comprobación mira el código SQLSTATE **y** el texto, igual que
     * el original: Laravel envuelve la PDOException y el código puede llegar
     * distinto, pero «Duplicate entry» sigue estando en el mensaje.
     */
    private function validarTarifa(array $input): void
    {
        $precio=$input['precio'] ?? null;
        if (!is_numeric($precio) || !is_finite((float)$precio) || (float)$precio<0 || (float)$precio>99999999.99 || mb_strlen(trim((string)($input['categoria']??'')))>50) {
            throw ApiException::make('Revise la categoría y el precio de la tarifa',422);
        }
    }

    private function errorDeTarifa(Throwable $e, string $prefijo): ApiException
    {
        if ($e instanceof ApiException) {
            return $e;
        }

        if ($e->getCode() == 23000 || str_contains($e->getMessage(), 'Duplicate entry')) {
            return ApiException::make('Ya existe una tarifa con esa categoría', 400);
        }

        report($e);

        return ApiException::make($prefijo . Db::mensajeDriver($e), 500);
    }

    // ─────────────────────────────── Ingresos ───────────────────────────────

    /** Identidad, exclusión de cuenta activa y escrituras se confirman juntas. */
    public function store(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        try {
            $resultado = \Illuminate\Support\Facades\DB::transaction(function () use ($input) {
                $configLlaves=ControlLlaves::prepararIngreso($input);
                $input['_modalidad_llaves']=$configLlaves['modalidad'];
                $input['_control_llaves_version']=$configLlaves['version'];
                $input['usuario_id']=$configLlaves['actor'];
                if (!empty($input['cliente_nombre']) && empty($input['cliente_id'])) {
                    $identidad = !empty($input['cliente_dni']) ? 'dni:'.trim($input['cliente_dni']) : 'nombre:'.mb_strtolower(trim($input['cliente_nombre']));
                    Db::run('INSERT INTO ingreso_identidades (clave) VALUES (?) ON DUPLICATE KEY UPDATE clave=clave', [hash('sha256',$identidad)]);
                }
                $clienteId = $this->resolverCliente($input);
                if ($clienteId) {
                    $cliente = Db::one('SELECT id, nombre_completo FROM clientes WHERE id = ? FOR UPDATE',[$clienteId]);
                    if (!$cliente) throw ApiException::make('Cliente no encontrado',404);
                    $activo = Db::one("SELECT id FROM ingresos WHERE cliente_activo = ? LIMIT 1 FOR UPDATE",[$clienteId]);
                    if ($activo) throw ApiException::make('El cliente ya tiene una cuenta ACTIVA. Cierre la cuenta anterior antes de abrir otra.',409);
                }
                return $this->crearIngreso($input,$clienteId);
            }, 3);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            if (Db::codigoDriver($e) === 1062) throw ApiException::make('El registro ya existe. Actualice la cuenta e intente nuevamente.',409);
            throw ApiException::make('Error al registrar ingreso: ' . Db::mensajeDriver($e), 500);
        }

        return Legacy::success($resultado, 201);
    }

    /**
     * Busca o crea el cliente a partir de los datos manuales del formulario.
     *
     * Primero por DNI, luego por nombre exacto, y si no aparece lo da de alta.
     * La misma lógica está duplicada en `ReservaController::store()`.
     */
    private function resolverCliente(mixed $input): mixed
    {
        $clienteId = $input['cliente_id'] ?? null;

        if ($clienteId || empty($input['cliente_nombre'])) {
            return $clienteId;
        }

        $nombreManual = trim((string) $input['cliente_nombre']);
        $dniManual = !empty($input['cliente_dni']) ? trim((string) $input['cliente_dni']) : null;

        if ($dniManual) {
            $existing = Db::one('SELECT id, nombre_completo FROM clientes WHERE dni = ?', [$dniManual]);
            if ($existing) {
                $clienteId = $existing['id'];
            }
        }

        if (!$clienteId) {
            $existing = Db::one('SELECT id FROM clientes WHERE nombre_completo = ?', [$nombreManual]);
            if ($existing) {
                $clienteId = $existing['id'];
            }
        }

        if (!$clienteId) {
            $clienteId = Db::insert(
                'INSERT INTO clientes (dni, nombre_completo) VALUES (?, ?)',
                [$dniManual, $nombreManual]
            );
        }

        return $clienteId;
    }

    /** Cuerpo transaccional de `store()`. */
    private function crearIngreso(mixed $input, mixed $clienteId): array
    {
        $numeradas=($input['_modalidad_llaves']??'CANTIDAD')==='NUMERACION';
        $llaveIds=$numeradas?ControlLlaves::ids($input['llave_ids']??[]):[];
        $llaves=$numeradas?0:filter_var($input['llaves_entregadas']??1,FILTER_VALIDATE_INT);
        if ($llaves===false || $llaves<0 || $llaves>10000) throw ApiException::make('Cantidad de llaves inválida',422);
        $detalleTarifas=TarifasIngreso::entrada($input);
        $subtotalAcceso=0.0;
        foreach ($detalleTarifas as $l) $subtotalAcceso+=(int)$l['cantidad']*(float)$l['precio_unitario'];
        $subtotalAcceso=round($subtotalAcceso,2);

        $pagoAnticipado = !empty($input['pago_anticipado']);
        $sesionCajaId = null;
        $boletaId = null;
        $numeroBoleta = null;

        if ($pagoAnticipado) {
            // Se busca la sesión del usuario y, si no la tiene, CUALQUIERA que
            // esté abierta. El cobro se acaba imputando a una caja ajena; es el
            // comportamiento actual y se conserva.
            $sesion = Db::one("SELECT id FROM sesiones_caja WHERE usuario_id = ? AND estado = 'ABIERTA'",
                [$input['usuario_id'] ?? 1]);

            if (!$sesion) {
                $sesion = Db::one("SELECT id FROM sesiones_caja WHERE estado = 'ABIERTA' ORDER BY id DESC LIMIT 1");
            }
            if (!$sesion) {
                throw new \Exception('No hay ninguna sesión de caja abierta. Por favor abra una caja antes de cobrar.');
            }

            $sesionCajaId = $sesion['id'];
            /*
             * El legacy calcula aquí un `$montoPagadoInicio` contra
             * `$subtotalAcceso`… y lo descarta unas líneas más abajo, donde lo
             * recalcula contra `$totalGeneral`. También hay un `if` con el cuerpo
             * comentado que no valida nada. Se omite el cálculo muerto; el que
             * cuenta es el segundo.
             */
        }

        // 2. Consumos iniciales: primero solo para calcular el total.
        $agrupados = [];
        foreach (($input['consumos'] ?? []) as $item) {
            $id = filter_var($item['producto_id'] ?? null, FILTER_VALIDATE_INT);
            $cantidad = filter_var($item['cantidad'] ?? null, FILTER_VALIDATE_INT);
            if (!$id || !$cantidad || $id < 1 || $cantidad < 1 || $cantidad > 10000) throw ApiException::make('Producto o cantidad inválidos',422);
            $agrupados[$id] = ($agrupados[$id] ?? 0) + $cantidad;
            if ($agrupados[$id] > 10000) throw ApiException::make('Cantidad fuera del límite',422);
        }
        ksort($agrupados);
        $items = []; $productos = []; $subtotalConsumos = 0;
        if ($agrupados) {
            $ids = array_keys($agrupados);
            $marks = implode(',',array_fill(0,count($ids),'?'));
            foreach (Db::all("SELECT id,tipo,stock,controla_stock,nombre,precio_venta,precio_alquiler FROM productos WHERE id IN ($marks) ORDER BY id FOR UPDATE",$ids) as $p) $productos[(int)$p['id']]=$p;
            foreach ($agrupados as $id=>$cantidad) {
                $p=$productos[$id] ?? null;
                if (!$p) throw ApiException::make('Producto no encontrado',422);
                if ($p['controla_stock'] && (int)$p['stock'] < $cantidad) throw ApiException::make("Stock insuficiente para '{$p['nombre']}'",422);
                $precio=(float)($p['tipo']==='ALQUILER' ? $p['precio_alquiler'] : $p['precio_venta']);
                $subtotalConsumos += $precio * $cantidad;
                $items[]=['producto_id'=>$id,'cantidad'=>$cantidad];
            }
        }

        $subtotalConsumos=round($subtotalConsumos,2);
        $totalGeneral = $subtotalAcceso + $subtotalConsumos;
        if (!is_finite($totalGeneral) || $totalGeneral > 99999999.99) throw ApiException::make('El importe supera el límite de la cuenta',422);

        // 3. Reparto del pago. El vuelto se descuenta SOLO del efectivo, así que
        // pagar de más en digital deja el excedente registrado como cobrado.
        if ($pagoAnticipado) {
            /*
             * DIVERGENCIA DELIBERADA [D-12]: Plin, transferencia y tarjeta
             * están RETIRADOS también aquí.
             *
             * El cierre se hizo en `/checkout` y este camino se quedó abierto:
             * unas líneas más abajo el legacy calculaba `$metodoPago = 'PLIN'`
             * y lo escribía en `boletas.metodo_pago`, que es
             * `enum('EFECTIVO','YAPE','MIXTO')`. Con MySQL fuera de modo
             * estricto —comprobado: `sql_mode` no lleva `STRICT_TRANS_TABLES`—
             * eso se guarda como CADENA VACÍA sin avisar. Después
             * `BoletasController::cambiarMonto()` resuelve la columna con un
             * `match($metodo)` que con `''` cae al default y mueve el dinero a
             * `monto_efectivo`: un adelanto con tarjeta acabaría contado como
             * billetes que deberían estar en el cajón.
             *
             * Nadie lo ha disparado todavía —las 1.665 boletas se reparten en
             * EFECTIVO, YAPE y MIXTO, ninguna vacía—, así que esto cierra una
             * puerta, no repara un daño.
             *
             * Se rechaza RUIDOSAMENTE, igual que en el cobro: mejor un 422 que
             * aceptar la petición y corromper el dato en silencio.
             */
            $noUsados = ['monto_plin' => 'Plin', 'monto_transferencia' => 'transferencia', 'monto_tarjeta' => 'tarjeta'];
            foreach ($noUsados as $campo => $nombre) {
                if ((float) ($input[$campo] ?? 0) != 0.0) {
                    throw ApiException::make("El pago por $nombre no está habilitado en este sistema", 422);
                }
            }

            $montoEfectivoInput = (float) ($input['monto_efectivo'] ?? 0);
            $montoYape = (float) ($input['monto_yape'] ?? 0);
            if ($montoEfectivoInput < 0 || $montoYape < 0 || $montoYape > $totalGeneral + 0.005) {
                throw ApiException::make('Revise los importes: no pueden ser negativos ni pagar por Yape más que el total.', 422);
            }
            $montoPlin = 0.0;
            $montoTransferencia = 0.0;
            $montoTarjeta = 0.0;

            $totalDigital = $montoYape;
            $montoInputTotal = $montoEfectivoInput + $totalDigital;

            $vuelto = $montoInputTotal > $totalGeneral ? $montoInputTotal - $totalGeneral : 0;
            $montoEfectivo = max(0, $montoEfectivoInput - $vuelto);
        } else {
            $montoEfectivo = 0;
            $montoYape = 0;
            $montoPlin = 0;
            $montoTransferencia = 0;
            $montoTarjeta = 0;
            $totalDigital = 0;
        }

        $montoPagadoInicio = $montoEfectivo + ($pagoAnticipado ? $totalDigital : 0);
        // Las reservas conservan el flujo anterior hasta conciliar sus adelantos.
        $pagosSeparados = empty($input['reserva_id']);

        // El adelanto de la reserva cuenta como ya pagado, y por sí solo marca la
        // cuenta como pagada por anticipado aunque no se haya cobrado nada más.
        if (!empty($input['reserva_id'])) {
            $adelantoReserva = (float) Db::col('SELECT adelanto FROM reservas WHERE id = ?', [$input['reserva_id']]);
            if ($adelantoReserva > 0) {
                $montoPagadoInicio += $adelantoReserva;
                $pagoAnticipado = true;
            }
        }

        $cantidadValues = []; // Compatibilidad con la lista de argumentos del INSERT.

        $codigo = $this->siguienteCodigoIngreso();

        $sql = "
            INSERT INTO ingresos (
                codigo, cliente_id, reserva_id,
                llaves_entregadas, subtotal_acceso, subtotal_consumos,
                usuario_id, estado,
                pagado_inicio, monto_pagado_inicio, pagos_separados,
                monto_efectivo, monto_yape, monto_plin, monto_transferencia, monto_tarjeta,
                created_at, fecha_ingreso
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVO', ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        ";

        /*
         * [D-0] Reintento ante colisión del correlativo. Dos cajas abriendo
         * cuenta a la vez pueden calcular el mismo número: el UNIQUE lo rechaza
         * con 1062 y aquí se recalcula en vez de abortar la operación.
         *
         * Es seguro reintentar DENTRO de la transacción porque un 1062 cancela
         * solo la sentencia, no la transacción.
         */
        $ingresoId = null;
        $intentos = 0;
        while (true) {
            try {
                $ingresoId = Db::insert($sql, array_merge(
                    [$codigo, $clienteId, $input['reserva_id'] ?? null],
                    $cantidadValues,
                    [
                        $llaves, $subtotalAcceso, $subtotalConsumos,
                        $input['usuario_id'] ?? 1,
                        $pagoAnticipado ? 1 : 0, $montoPagadoInicio, $pagosSeparados ? 1 : 0,
                        $montoEfectivo, $montoYape, $montoPlin, $montoTransferencia, $montoTarjeta,
                    ]
                ));
                break;
            } catch (Throwable $e) {
                if (Db::codigoDriver($e) !== 1062 || ++$intentos >= 5) {
                    throw $e;
                }
                $codigo = $this->siguienteCodigoIngreso();
            }
        }

        Db::run('UPDATE ingresos SET modalidad_llaves=?,control_llaves_version=? WHERE id=?',[$input['_modalidad_llaves']??'CANTIDAD',$input['_control_llaves_version'],$ingresoId]);
        if($numeradas) ControlLlaves::asignar((int)$ingresoId,$llaveIds,Actor::autenticado());
        TarifasIngreso::guardar((int)$ingresoId,$detalleTarifas);

        // 5. Consumos iniciales, ahora de verdad.
        foreach ($items as $item) {
            $prod = $productos[(int) $item['producto_id']];

            $precio = ($prod['tipo'] === 'ALQUILER') ? (float) $prod['precio_alquiler'] : (float) $prod['precio_venta'];

            Db::insert('
                INSERT INTO consumos (ingreso_id, producto_id, cantidad, precio_unitario, tipo, estado_alquiler, created_at)
                VALUES (?, ?, ?, ?, ?, ?, NOW())
            ', [
                $ingresoId,
                $item['producto_id'],
                $item['cantidad'],
                $precio,
                $prod['tipo'],
                ($prod['tipo'] === 'ALQUILER') ? 'EN_USO' : null,
            ]);

            // Aquí el descuento de stock NO mira ni ubicación ni categoría: es la
            // cuarta variante de las reglas de D-4, distinta de las tres de
            // ConsumosController.
            if ((bool) $prod['controla_stock']) {
                Db::run('UPDATE productos SET stock = stock - ? WHERE id = ?',
                    [(int) $item['cantidad'], $item['producto_id']]);
            }
        }

        // 6. Vínculo con la reserva: la pone EN_USO, crea el consumo de servicio
        // y deja el temporizador listo para arrancar.
        if (!empty($input['reserva_id'])) {
            $this->vincularReserva($input['reserva_id'], $ingresoId);
        }

        // 7. Boleta, si hubo pago anticipado.
        if ($pagosSeparados && $pagoAnticipado && $montoPagadoInicio > 0) {
            Db::insert('INSERT INTO ingreso_anticipos (ingreso_id, sesion_caja_id, usuario_id, efectivo, yape) VALUES (?, ?, ?, ?, ?)',
                [$ingresoId, $sesionCajaId, Actor::autenticado(), $montoEfectivo, $montoYape]);
        } elseif ($pagoAnticipado && $montoPagadoInicio > 0) {
            [$boletaId, $numeroBoleta] = $this->emitirBoletaDeAnticipo(
                $ingresoId, $clienteId, $montoPagadoInicio, $sesionCajaId,
                $montoEfectivo, $montoYape, $montoPlin, $montoTransferencia, $montoTarjeta
            );
        }

        return [
            'id'              => (int) $ingresoId,
            'codigo'          => $codigo,
            'total_acceso'    => $subtotalAcceso,
            'pagado_inicio'   => $pagoAnticipado,
            'boleta_generada' => $numeroBoleta,
            'boleta_id'       => $boletaId,
        ];
    }

    /** Enlaza una reserva con la cuenta recién abierta. */
    private function vincularReserva(mixed $reservaId, mixed $ingresoId): void
    {
        $reserva = Db::one('SELECT * FROM reservas WHERE id = ?', [$reservaId]);
        if (!$reserva) {
            return;
        }

        // Aforo del recurso. Ojo: cuenta servicios activos SIN filtrar por fecha,
        // así que un servicio no finalizado de otro día también ocupa plaza.
        $recursoData = Db::one('SELECT capacidad_maxima, nombre FROM recursos WHERE id = ?', [$reserva['recurso_id']]);
        $capacidad = (int) ($recursoData['capacidad_maxima'] ?? 1);
        $nombreRecurso = $recursoData['nombre'] ?? 'Recurso';

        $ocupado = (int) Db::col("
            SELECT COUNT(*) FROM servicios_activos
            WHERE recurso_id = ? AND estado != 'FINALIZADO'
        ", [$reserva['recurso_id']]);

        if ($ocupado >= $capacidad) {
            throw new \Exception("El servicio '$nombreRecurso' ya alcanzó su CAPACIDAD MÁXIMA ($capacidad). No puede iniciar otra estadía hasta que se libere un espacio.");
        }

        Db::run("UPDATE reservas SET estado = 'EN_USO', ingreso_id = ? WHERE id = ?", [$ingresoId, $reservaId]);

        // Producto de servicio cableado por id: 26 para jacuzzi, 25 para todo lo
        // demás. Si alguien borra o renumera esos productos, el consumo apunta a
        // un producto inexistente y la FK lo rechaza.
        $tipoRecurso = Db::col('SELECT tipo FROM recursos WHERE id = ?', [$reserva['recurso_id']]);
        $productoId = (strpos(strtoupper((string) $tipoRecurso), 'JACUZZI') !== false) ? 26 : 25;

        $consumoId = Db::insert("
            INSERT INTO consumos (ingreso_id, producto_id, tipo, cantidad, precio_unitario)
            VALUES (?, ?, 'SERVICIO', 1, ?)
        ", [$ingresoId, $productoId, $reserva['precio_total']]);

        Db::insert("
            INSERT INTO servicios_activos (consumo_id, recurso_id, ingreso_id, hora_inicio, hora_fin_estimada, duracion_original, estado)
            VALUES (?, ?, ?, NULL, NULL, ?, 'PENDIENTE')
        ", [$consumoId, $reserva['recurso_id'], $ingresoId, $reserva['duracion_minutos']]);

        Db::run('UPDATE ingresos SET subtotal_servicios = ? WHERE id = ?',
            [(float) $reserva['precio_total'], $ingresoId]);

        // Arrastra los consumos que ya colgaban de la reserva. En la práctica
        // nunca hay ninguno: `consumos.reserva_id` no se rellena en ningún sitio
        // (ver HALLAZGOS §5f).
        Db::run('UPDATE consumos SET ingreso_id = ? WHERE reserva_id = ?', [$ingresoId, $reservaId]);
        Db::run('UPDATE servicios_activos SET ingreso_id = ? WHERE consumo_id IN (SELECT id FROM consumos WHERE ingreso_id = ?)',
            [$ingresoId, $ingresoId]);

        (new ConsumosController())->updateIngresoTotals((int) $ingresoId);
    }

    /**
     * Boleta del anticipo.
     *
     * [D-3] El correlativo es `MAX(numero)+1` sin `FOR UPDATE`: dos cobros
     * simultáneos pueden calcular el mismo número.
     *
     * @return array{0: string, 1: string} id y número de boleta
     */
    private function emitirBoletaDeAnticipo(
        mixed $ingresoId,
        mixed $clienteId,
        float $montoPagadoInicio,
        mixed $sesionCajaId,
        float $montoEfectivo,
        float $montoYape,
        float $montoPlin,
        float $montoTransferencia,
        float $montoTarjeta
    ): array {
        $serie = 'B001';
        $maxNumero = Db::col("SELECT MAX(numero) FROM boletas WHERE serie = '$serie'");
        $numero = $maxNumero ? ((int) $maxNumero + 1) : 1;
        $numeroBoleta = "$serie-" . str_pad((string) $numero, 8, '0', STR_PAD_LEFT);

        $clienteNombre = 'Cliente General';
        $clienteDni = '';
        $clienteDireccion = '';
        if ($clienteId) {
            $cli = Db::one('SELECT * FROM clientes WHERE id = ?', [$clienteId]);
            if ($cli) {
                $clienteNombre = $cli['nombre_completo'];
                $clienteDni = $cli['dni'];
                $clienteDireccion = $cli['direccion'];
            }
        }

        /*
         * El orden de las ramas importa: si algo se pagó fuera del efectivo se
         * marca MIXTO, aunque solo haya un método digital.
         *
         * La rama de PLIN se retiró con el resto de medios no usados [D-12]:
         * era la única que podía producir un valor que el enum no admite.
         * Ahora solo salen los tres que la columna acepta.
         */
        $metodoPago = 'EFECTIVO';
        if ($montoPagadoInicio > $montoEfectivo) {
            $metodoPago = 'MIXTO';
        } elseif ($montoYape > 0) {
            $metodoPago = 'YAPE';
        }

        // IGV desglosado hacia atrás sobre el total. Sin redondear: la columna
        // es DECIMAL(10,2) y MySQL trunca al guardar.
        $subtotalBase = $montoPagadoInicio / 1.18;

        $boletaId = Db::insert('
            INSERT INTO boletas (
                serie, numero, ingreso_id,
                cliente_nombre, cliente_dni, cliente_direccion,
                subtotal, total,
                metodo_pago, monto_efectivo, monto_yape, monto_plin, monto_transferencia, monto_tarjeta,
                sesion_caja_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ', [
            $serie, $numero, $ingresoId,
            $clienteNombre, $clienteDni, $clienteDireccion,
            $subtotalBase, $montoPagadoInicio,
            $metodoPago, $montoEfectivo, $montoYape, $montoPlin, $montoTransferencia, $montoTarjeta,
            $sesionCajaId,
        ]);

        return [$boletaId, $numeroBoleta];
    }

    /**
     * POST /ingresos/agregar-personas
     *
     * Suma o resta personas de una cuenta abierta y recalcula el acceso. Los
     * valores negativos están permitidos y se recortan a cero con `max(0, …)`,
     * pero el coste se resta igual: quitar personas ABARATA la cuenta.
     */
    public function addPersonas(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);
        $ingresoId = $input['ingreso_id'] ?? null;

        if (!$ingresoId) {
            throw ApiException::make('ID de ingreso requerido', 422);
        }

        try {
            $resultado = \Illuminate\Support\Facades\DB::transaction(function () use ($input, $ingresoId) {
                $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ? FOR UPDATE', [$ingresoId]);
                if (!$ingreso) {
                    throw ApiException::make('Ingreso no encontrado', 404);
                }

                if(isset($input['cantidad_candados'])) {
                    $delta=filter_var($input['cantidad_candados'],FILTER_VALIDATE_INT);
                    $nuevo=(int)$ingreso['llaves_entregadas']+(int)$delta;
                    if($delta===false || $nuevo<(int)$ingreso['llaves_devueltas'] || $nuevo<0 || $nuevo>10000) throw ApiException::make('La cantidad de candados no puede ser menor que lo devuelto ni superar 10000',422);
                }
                if(($ingreso['modalidad_llaves']??'CANTIDAD')==='NUMERACION' && !empty($input['cantidad_candados'])) throw ApiException::make('Entregue llaves específicas desde el control de llaves',422);
                if (!empty($ingreso['tarifas_normalizadas'])) {
                    if (!in_array($ingreso['estado'],['ACTIVO','PENDIENTE_PAGO'],true)) throw ApiException::make('La cuenta ya no admite cambios de entradas',409);
                    return TarifasIngreso::ajustar($ingreso,$input);
                }
                foreach (TarifasIngreso::catalogo() as $t) {
                    if (!isset($input[$t['clave']])) continue;
                    if (!$t['columna_legacy'] && (float)$input[$t['clave']]!==0.0) throw ApiException::make('Esta tarifa nueva solo se puede añadir a cuentas nuevas.',409);
                    $input[$t['clave_legacy']]=$input[$t['clave']];
                }

                $tarifaColMap = TarifaColumnas::mapaDePrecios();

                $costoAdicional = 0;
                $updateParts = [];
                $updateValues = [];

                foreach ($tarifaColMap as $col => $precio) {
                    $cantAdd = (int) ($input[$col] ?? 0);
                    if ($cantAdd !== 0) {
                        if (!empty($ingreso['pagos_separados'])) {
                            $categoria = null;
                            foreach (Db::all('SELECT categoria FROM tarifas WHERE activo = 1') as $tarifa) {
                                if (TarifaColumnas::paraCategoria($tarifa['categoria']) === $col) $categoria = $tarifa['categoria'];
                            }
                            $descripcion = 'ACCESO ' . strtoupper((string) $categoria);
                            if ($cantAdd > 0) {
                                Db::insert('INSERT INTO ingreso_acceso_detalles (ingreso_id, descripcion, cantidad, precio) VALUES (?, ?, ?, ?)', [$ingresoId, $descripcion, $cantAdd, $precio]);
                                $costoAdicional += $cantAdd * $precio;
                            } else {
                                $quitar = -$cantAdd;
                                foreach (Db::all('SELECT id, cantidad, precio FROM ingreso_acceso_detalles WHERE ingreso_id = ? AND descripcion = ? ORDER BY id DESC FOR UPDATE', [$ingresoId, $descripcion]) as $detalle) {
                                    $retirar = min($quitar, (int) $detalle['cantidad']);
                                    $costoAdicional -= $retirar * (float) $detalle['precio'];
                                    if ($retirar === (int) $detalle['cantidad']) Db::run('DELETE FROM ingreso_acceso_detalles WHERE id = ?', [$detalle['id']]);
                                    else Db::run('UPDATE ingreso_acceso_detalles SET cantidad = cantidad - ? WHERE id = ?', [$retirar, $detalle['id']]);
                                    $quitar -= $retirar;
                                    if ($quitar === 0) break;
                                }
                            }
                        } else {
                            $costoAdicional += $cantAdd * $precio;
                        }
                        $updateParts[] = "`$col` = ?";
                        $updateValues[] = max(0, ($ingreso[$col] ?? 0) + $cantAdd);
                    }
                }

                // Las llaves no son una tarifa de persona: campo fijo aparte.
                $addCandados = (int) ($input['cantidad_candados'] ?? 0);
                if ($addCandados !== 0) {
                    $updateParts[] = 'llaves_entregadas = ?';
                    $updateValues[] = max(0, $ingreso['llaves_entregadas'] + $addCandados);
                }

                if ($updateParts === []) {
                    /*
                     * El legacy responde aquí «No hay cambios» y llama a
                     * `rollBack()` DESPUÉS del `Response::success()`, que hace
                     * `exit`: el rollback nunca se ejecuta y la transacción muere
                     * al cerrarse la conexión. Da igual, porque hasta aquí solo
                     * ha habido lecturas. Se señaliza con un marcador y la
                     * respuesta se emite fuera de la transacción, que es la única
                     * forma correcta de hacerlo en Laravel.
                     */
                    return ['sin_cambios' => true];
                }

                $updateParts[] = 'subtotal_acceso = ?';
                $updateValues[] = max(0, $ingreso['subtotal_acceso'] + $costoAdicional);

                $updateValues[] = $ingresoId;
                Db::run('UPDATE ingresos SET ' . implode(', ', $updateParts) . ' WHERE id = ?', $updateValues);

                (new ConsumosController())->updateIngresoTotals((int) $ingresoId);

                return ['id' => $ingresoId, 'costo_adicional' => $costoAdicional];
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al actualizar ingreso: ' . Db::mensajeDriver($e), 500);
        }

        if (isset($resultado['sin_cambios'])) {
            return Legacy::success(['message' => 'No hay cambios']);
        }

        return Legacy::success($resultado);
    }

    /**
     * GET /ingresos/activos
     *
     * Ventana de 24 horas móvil. Una cuenta que se quede abierta más de un día
     * desaparece de la pantalla de recepción sin cerrarse.
     *
     * Orden: la cuenta recién abierta encabeza la lista. Antes el ORDER BY
     * empezaba por `CASE WHEN estado = 'PENDIENTE_DEVOLUCION' THEN 0 ELSE 1`,
     * que empujaba al final TODO lo demás —incluido el ingreso que la
     * recepcionista acaba de registrar— cuando había una cuenta en ese estado.
     * Ese estado ya no se produce (el camino que lo creaba se cerró en
     * `BoletasController::processCheckout`; no queda ni un registro en la base),
     * así que la excepción solo podía romper el orden cronológico. El desempate
     * por `id` cubre dos cajas abriendo cuenta en el mismo segundo.
     */
    public function getActivos(): JsonResponse
    {
        return Legacy::success(ControlLlaves::hidratar(TarifasIngreso::hidratar(Db::all("
            SELECT
                i.*,
                COALESCE(c.nombre_completo, r.nombre_temporal, 'Cliente General') as cliente_nombre,
                (SELECT COUNT(*) FROM servicios_activos sa WHERE sa.ingreso_id = i.id AND sa.estado != 'FINALIZADO') as servicios_con_timer,
                (SELECT COUNT(*) FROM consumos co WHERE co.ingreso_id = i.id AND co.tipo = 'ALQUILER' AND co.estado_alquiler = 'EN_USO') as items_pendientes_alquiler,
                COALESCE(i.monto_pagado_inicio, 0) as total_pagado_calculado,
                CASE
                    WHEN COALESCE(i.total,0) <= (COALESCE(i.monto_pagado_inicio,0) + 0.005)
                    THEN 'PAGADO'
                    ELSE 'PENDIENTE'
                END as estado_pago_label
            FROM ingresos i
            LEFT JOIN clientes c ON i.cliente_id = c.id
            LEFT JOIN reservas r ON i.reserva_id = r.id
            WHERE i.estado IN ('ACTIVO', 'PENDIENTE_PAGO', 'PENDIENTE_DEVOLUCION')
            ORDER BY i.fecha_ingreso DESC, i.id DESC
        "))));
    }

    /** POST /ingresos/devolver-llaves */
    public function devolverLlaves(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['ingreso_id']) || !isset($input['cantidad'])) {
            throw ApiException::make('Datos incompletos', 422);
        }

        $validada = filter_var($input['cantidad'], FILTER_VALIDATE_INT);
        $cantidad = $validada === false ? 0 : (int) $validada;
        if ($cantidad <= 0) {
            throw ApiException::make('La cantidad debe ser mayor a 0', 400);
        }

        try {
            $devueltas = \Illuminate\Support\Facades\DB::transaction(function () use ($input, $cantidad) {
                $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ? FOR UPDATE', [$input['ingreso_id']]);
                if (!$ingreso) {
                    throw ApiException::make('Ingreso no encontrado', 404);
                }

                if(($ingreso['modalidad_llaves']??'CANTIDAD')==='NUMERACION') throw ApiException::make('Seleccione las asignaciones específicas a devolver',422);
                if (!in_array($ingreso['estado'],['ACTIVO','PENDIENTE_PAGO','PENDIENTE_DEVOLUCION'],true)) throw ApiException::make('La cuenta no admite devoluciones de llaves',409);
                $clave=$input['operacion_id'] ?? null;
                if ($clave !== null) {
                    if (!is_string($clave) || !preg_match('/^[a-zA-Z0-9-]{8,64}$/',$clave)) throw ApiException::make('Identificador de devolución inválido',422);
                    $previa=Db::one('SELECT cantidad,resultado FROM ingreso_operaciones WHERE ingreso_id=? AND clave=? AND tipo=?',[$ingreso['id'],$clave,'LLAVES']);
                    if ($previa) {
                        if ((int)$previa['cantidad'] !== $cantidad) throw ApiException::make('La operación ya existe con otra cantidad',409);
                        return (int)$previa['resultado'];
                    }
                }
                $currentDevueltas = (int) $ingreso['llaves_devueltas'];
                $totalEntregadas = (int) $ingreso['llaves_entregadas'];

                if (($currentDevueltas + $cantidad) > $totalEntregadas) {
                    throw ApiException::make("No se pueden devolver más llaves de las entregadas ($totalEntregadas)", 400);
                }

                $newDevueltas = $currentDevueltas + $cantidad;
                Db::run('UPDATE ingresos SET llaves_devueltas = ? WHERE id = ?', [$newDevueltas, $ingreso['id']]);

                if ($clave !== null) Db::insert('INSERT INTO ingreso_operaciones (ingreso_id,clave,tipo,cantidad,resultado) VALUES (?,?,?,?,?)',[$ingreso['id'],$clave,'LLAVES',$cantidad,$newDevueltas]);
                ControlLlaves::finalizarSiCorresponde((int)$ingreso['id']);
                return $newDevueltas;
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            // Aquí el mensaje va en `details`, no concatenado: es el único de la
            // clase que lo hace así.
            throw ApiException::make('Error al devolver llaves', 500, Db::mensajeDriver($e));
        }

        return Legacy::success(['llaves_devueltas' => $devueltas]);
    }

    /**
     * POST /ingresos/anular
     *
     * DESVIACIÓN DELIBERADA: no se portan los dos `file_put_contents` a
     * `backend/anular_errors.log` que el legacy escribe en cada anulación y en
     * cada fallo. Misma decisión que con los volcados de depuración de A4, A5
     * y A7.
     */
    public function anular(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);
        $id = $input['id'] ?? null;

        if (!$id) {
            throw ApiException::make('ID de ingreso requerido', 422);
        }

        // El motivo y el responsable de la anulacion.
        //
        // `boletas` ya tenia las tres columnas -`motivo_anulacion`,
        // `anulada_por` y `anulada_at`- y solo se rellenaba la ultima: el
        // motivo era el literal 'Anulacion de ingreso' para todas, y quien
        // anulaba no se guardaba en ninguna parte. Anular restaura stock,
        // descuadra caja y marca una boleta ya entregada; que no quedara
        // rastro de quien y por que era la peor laguna del registro.
        //
        // El parametro es OPCIONAL a proposito: exigirlo cambiaria la respuesta
        // de los casos `ingresos.anular.*` del manifiesto de contrato, y la
        // obligatoriedad ya la impone la interfaz, que es quien tiene delante a
        // la persona a la que preguntarle. Sin motivo se conserva el literal
        // anterior, que es lo que hay en las filas historicas.
        $motivo = trim((string) ($input['motivo'] ?? ''));
        $motivo = $motivo !== '' ? mb_substr($motivo, 0, 255) : 'Anulación de ingreso';
        $responsable = Actor::autenticado();

        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($id, $motivo, $responsable): void {
                ControlLlaves::configuracion(true,true);
                $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ? FOR UPDATE', [$id]);
                if($ingreso && ($ingreso['modalidad_llaves']==='NUMERACION' || $ingreso['control_llaves_version']!==null) && ControlLlaves::pendientes($ingreso)>0) throw ApiException::make('Resuelva las llaves entregadas antes de anular',409);

                // Excepciones normales, no ApiException: el legacy las envuelve
                // en el 500 «Error al anular: …», no en un 404.
                if (!$ingreso) {
                    throw new \Exception('Ingreso no encontrado');
                }
                if ($ingreso['estado'] === 'ANULADO') {
                    throw new \Exception('El ingreso ya está anulado');
                }
                if (!empty($ingreso['pagos_separados']) && (float) $ingreso['monto_pagado_inicio'] > 0) {
                    throw ApiException::make('Esta cuenta tiene pagos registrados. La anulación con devolución aún no está disponible.', 409);
                }

                Db::run(
                    'UPDATE boletas SET anulada = 1, motivo_anulacion = ?, anulada_por = ?, anulada_at = NOW() WHERE ingreso_id = ?',
                    [$motivo, $responsable, $id]
                );

                // Reposición de stock: aquí las categorías exentas son {3, 13, 4},
                // otra combinación distinta de las de ConsumosController. Y esta
                // sí consulta `productos.categoria_id`, que existe, así que a
                // diferencia de `destroy()` no emite ningún aviso.
                foreach (Db::all('SELECT producto_id, cantidad, tipo FROM consumos WHERE ingreso_id = ?', [$id]) as $con) {
                    $prod = Db::one('SELECT controla_stock FROM productos WHERE id = ?', [$con['producto_id']]);

                    if ($prod && (bool) $prod['controla_stock']) {
                        Db::run('UPDATE productos SET stock = stock + ? WHERE id = ?',
                            [(int) $con['cantidad'], $con['producto_id']]);
                    }
                }

                Db::run("UPDATE servicios_activos SET estado = 'FINALIZADO' WHERE ingreso_id = ?", [$id]);

                if ($ingreso['reserva_id']) {
                    Db::run("UPDATE reservas SET estado = 'CANCELADA' WHERE id = ?", [$ingreso['reserva_id']]);
                }

                Db::run("UPDATE ingresos SET estado = 'ANULADO', fecha_salida = NOW() WHERE id = ?", [$id]);
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al anular: ' . Db::mensajeDriver($e), 500);
        }

        return Legacy::success(['message' => 'Ingreso anulado correctamente. Stock restaurado y caja sincronizada.']);
    }

    /**
     * POST /ingresos/actualizar-cliente
     * Actualiza o asocia el nombre y/o DNI del cliente en una cuenta activa.
     */
    public function actualizarCliente(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?: [];

        $ingresoId = $input['ingreso_id'] ?? null;
        $nombre = trim((string) ($input['cliente_nombre'] ?? $input['nombre'] ?? ''));
        $dni = !empty($input['cliente_dni']) ? trim((string) $input['cliente_dni']) : (!empty($input['dni']) ? trim((string) $input['dni']) : null);

        if (!$ingresoId) {
            throw ApiException::make('ID de ingreso requerido', 422);
        }

        if ($nombre === '') {
            throw ApiException::make('El nombre del cliente no puede estar vacío', 422);
        }

        $ingreso = Db::one('SELECT id, cliente_id, reserva_id, estado FROM ingresos WHERE id = ?', [$ingresoId]);
        if (!$ingreso) {
            throw ApiException::make('Ingreso no encontrado', 404);
        }

        if (!in_array($ingreso['estado'], ['ACTIVO', 'PENDIENTE_PAGO', 'PENDIENTE_DEVOLUCION'], true)) {
            throw ApiException::make('Solo se puede editar el cliente de cuentas activas', 400);
        }

        $clienteId = $ingreso['cliente_id'];

        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($ingresoId, $ingreso, $clienteId, $nombre, $dni) {
                $targetClienteId = $clienteId;

                if ($dni !== null && $dni !== '') {
                    $clienteConDni = Db::one('SELECT id FROM clientes WHERE dni = ?', [$dni]);
                    if ($clienteConDni) {
                        $targetClienteId = (int) $clienteConDni['id'];
                        Db::run('UPDATE clientes SET nombre_completo = ? WHERE id = ?', [$nombre, $targetClienteId]);
                    } elseif ($targetClienteId) {
                        Db::run('UPDATE clientes SET nombre_completo = ?, dni = ? WHERE id = ?', [$nombre, $dni, $targetClienteId]);
                    } else {
                        $targetClienteId = (int) Db::insert(
                            'INSERT INTO clientes (dni, nombre_completo) VALUES (?, ?)',
                            [$dni, $nombre]
                        );
                    }
                } else {
                    if ($targetClienteId) {
                        Db::run('UPDATE clientes SET nombre_completo = ? WHERE id = ?', [$nombre, $targetClienteId]);
                    } else {
                        $existente = Db::one('SELECT id FROM clientes WHERE nombre_completo = ? LIMIT 1', [$nombre]);
                        if ($existente) {
                            $targetClienteId = (int) $existente['id'];
                        } else {
                            $targetClienteId = (int) Db::insert(
                                'INSERT INTO clientes (dni, nombre_completo) VALUES (NULL, ?)',
                                [$nombre]
                            );
                        }
                    }
                }

                if ($targetClienteId && (int) ($ingreso['cliente_id'] ?? 0) !== $targetClienteId) {
                    Db::run('UPDATE ingresos SET cliente_id = ? WHERE id = ?', [$targetClienteId, $ingresoId]);
                }

                if (!empty($ingreso['reserva_id'])) {
                    Db::run('UPDATE reservas SET nombre_temporal = ? WHERE id = ?', [$nombre, $ingreso['reserva_id']]);
                }
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al actualizar cliente: ' . Db::mensajeDriver($e), 500);
        }

        return Legacy::success([
            'ingreso_id'     => $ingresoId,
            'cliente_nombre' => $nombre,
            'cliente_dni'    => $dni,
            'message'        => 'Nombre del cliente actualizado correctamente',
        ]);
    }

    /** Identidad mínima autorizada y estado ACTIVO en una sola consulta. */
    public function identificar(Request $request): JsonResponse
    {
        $dni=(string)$request->query('dni','');
        if (!preg_match('/^[0-9]{8}$/',$dni)) throw ApiException::make('DNI debe tener 8 dígitos',422);
        $fila=Db::one("SELECT c.id,c.dni,c.nombre_completo,c.es_academia,i.id AS ingreso_id,i.codigo,i.fecha_ingreso
            FROM clientes c LEFT JOIN ingresos i ON i.cliente_activo=c.id
            WHERE c.dni=? LIMIT 1",[$dni]);
        if (!$fila) return Legacy::success(['cliente'=>null,'ingreso'=>null]);
        return Legacy::success([
            'cliente'=>array_intersect_key($fila,array_flip(['id','dni','nombre_completo','es_academia'])),
            'ingreso'=>$fila['ingreso_id'] ? ['id'=>$fila['ingreso_id'],'codigo'=>$fila['codigo'],'fecha_ingreso'=>$fila['fecha_ingreso']] : null,
        ]);
    }

    /** GET /ingresos/check-status?cliente_id=N */
    public function checkStatus(Request $request): JsonResponse
    {
        $clienteId = $request->query('cliente_id');
        if (!$clienteId) {
            throw ApiException::make('ID de cliente requerido', 422);
        }

        $ingreso = Db::one("SELECT id, codigo, fecha_ingreso FROM ingresos WHERE cliente_id = ? AND estado = 'ACTIVO' LIMIT 1",
            [$clienteId]);

        return Legacy::success([
            'has_active' => (bool) $ingreso,
            // `false`, NO `null`. El legacy emite lo que devuelve `PDO::fetch()`,
            // que sin filas es `false`, y así sale en el JSON. `Db::one()`
            // devuelve null, de modo que hay que traducirlo a mano o el cuerpo
            // cambia de `"ingreso":false` a `"ingreso":null`.
            'ingreso'    => $ingreso ?? false,
        ]);
    }

    /** Serie ING por año de America/Lima; contador transaccional. */
    private function siguienteCodigoIngreso(): string
    {
        return \App\Support\CorrelativoIngreso::siguiente();
    }
}
