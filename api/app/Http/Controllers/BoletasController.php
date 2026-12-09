<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\Actor;
use App\Support\ControlLlaves;
use App\Support\Db;
use App\Support\Legacy;
use App\Support\Rol;
use App\Support\Sunat\EmisorBoletas;
use App\Support\TarifaColumnas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

/**
 * Checkout y boletas.
 *
 * Port de `App\Controllers\BoletasController`. Es la pieza con más dinero en
 * juego de todo el sistema y la que más comportamiento raro esconde. Lo que hay
 * que saber antes de tocar nada:
 *
 * **[D-11] El `numero` de la respuesta del checkout es SIEMPRE null.** El
 * correlativo se calcula (`B001-00001234`), y treinta líneas más abajo la
 * variable que lo guarda se reinicializa a null antes de usarse. La boleta se
 * emite con su número correcto en la base; lo que se pierde es el dato en la
 * respuesta. El frontend nunca ha podido enseñarlo.
 *
 * **[D-13] El correlativo se toma con `MAX(numero)` sin bloqueo**, dentro de la
 * transacción pero sin `FOR UPDATE`. Dos checkouts simultáneos leen el mismo
 * máximo e intentan emitir dos boletas con el mismo número.
 *
 * MEDIDO con `tools/contract/doble_cobro.php`: no llegan a duplicarse, porque
 * la clave única `uk_serie_numero` rechaza la segunda. Pero la rechaza con un
 * 500 en la cara del cajero, no con un mensaje.
 *
 * Y hay una consecuencia que conviene tener presente antes de tocar nada: esa
 * clave única es hoy **lo único** que impide cobrar dos veces la misma cuenta
 * por la vía de la concurrencia. Quien «arregle» [D-13] dándole a cada
 * transacción un número propio —una secuencia, un UUID— sin arreglar antes la
 * guarda de reentrada, retiraría la red sin poner otra. La guarda ya bloquea
 * la fila (ver `processCheckout`), así que el orden correcto es ese.
 *
 * ── Medios de pago: solo EFECTIVO, YAPE y MIXTO [D-12] ──────────────────────
 *
 * Plin, transferencia y tarjeta están **retirados** por decisión del
 * responsable. El legacy podía calcular esos tres nombres y guardarlos en una
 * columna cuyo enum no los admite, dejándola en cadena vacía; un ajuste
 * posterior movía entonces el dinero a efectivo. Nunca se usaron —0 de 1.654
 * boletas— así que en vez de ampliar el enum se cerró el camino, y se cierra
 * ruidosamente: intentar cobrar así devuelve 422.
 *
 * Divergencias deliberadas respecto al legacy, todas declaradas en el harness:
 * el vuelto ya no se cuenta como cobrado, editar una boleta de una caja cerrada
 * exige ADMINISTRADOR, se escriben todas las columnas `cantidad_*` [D-17], la
 * solicitud de ajuste pasa de APROBADA a COMPLETADA [D-14] y los tres medios de
 * pago de arriba se rechazan.
 */
final class BoletasController extends Controller
{
    /** El IGV va cableado en el legacy; no sale de `configuracion`. */
    private const DIVISOR_IGV = 1.18;

    /** POST /checkout */
    public function processCheckout(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?? [];

        if (empty($input['ingreso_id']) || !isset($input['monto_efectivo']) || !isset($input['monto_yape'])) {
            throw ApiException::make('Datos de cobro incompletos', 422);
        }

        /*
         * El interruptor de comprobante del modal de cobro.
         *
         * Por defecto SÍ se emite: quien no manda el campo —el frontend viejo,
         * una integración, una prueba— obtiene el comportamiento correcto. Solo
         * un `false` explícito lo desactiva.
         *
         * `FILTER_VALIDATE_BOOL` y no un cast: `(bool) "false"` es `true`, y esa
         * cadena es exactamente lo que llega si algún día alguien manda el campo
         * por query en vez de por JSON.
         */
        $emitirComprobante = filter_var($input['emitir_boleta'] ?? true, FILTER_VALIDATE_BOOL);

        try {
            /*
             * El legacy corta con `Response::error()`, que hace `exit` dejando la
             * transacción abierta y confiando en que el destructor de PDO la
             * revierta. Aquí se lanza dentro del closure: Laravel revierte de
             * forma explícita y el resultado observable es el mismo.
             */
            $resultado = \Illuminate\Support\Facades\DB::transaction(function () use ($input, $emitirComprobante) {
                /*
                 * `FOR UPDATE`: la guarda de reentrada solo sirve si nadie más
                 * puede leer la fila mientras se decide.
                 *
                 * Sin el bloqueo, dos cobros simultáneos del MISMO ingreso leen
                 * ambos `ACTIVO`, ambos pasan la comprobación de abajo y ambos
                 * emiten boleta. No es teórico: el negocio tiene dos equipos
                 * —recepción y cocina— y el `disabled` del botón solo protege
                 * contra el doble clic en una pantalla, no contra dos.
                 *
                 * Con el bloqueo, el segundo espera a que el primero confirme,
                 * relee `FINALIZADO` y recibe el 400 que le corresponde.
                 *
                 * Es lo mismo que ya hacía `IngresosController::anular()`. El
                 * correlativo de boleta sigue sin bloquear [D-13]: es otra
                 * decisión y otro cambio.
                 */
                ControlLlaves::configuracion(true,true);
                $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ? FOR UPDATE', [$input['ingreso_id']]);

                if (!$ingreso) {
                    throw ApiException::make('Ingreso no encontrado', 404);
                }

                if ($ingreso['estado'] === 'FINALIZADO' || $ingreso['estado'] === 'CERRADO') {
                    throw ApiException::make('Este ingreso ya fue procesado anteriormente', 400);
                }

                // Devolución automática: se marca todo como devuelto ANTES de
                // validar pendientes, y se relee el ingreso para que el recuento
                // de llaves de más abajo vea los valores nuevos.
                if (!empty($input['devolver_todo']) && $ingreso['modalidad_llaves']==='NUMERACION') throw ApiException::make('Las llaves numeradas deben devolverse físicamente por asignación',422);
                if (!empty($input['devolver_todo'])) {
                    Db::run('UPDATE ingresos SET llaves_devueltas = llaves_entregadas WHERE id = ?', [$ingreso['id']]);
                    Db::run("UPDATE consumos SET estado_alquiler = 'DEVUELTO' WHERE ingreso_id = ? AND tipo = 'ALQUILER' AND estado_alquiler = 'EN_USO'",
                        [$ingreso['id']]);

                    $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ?', [$input['ingreso_id']]);
                }

                $pendientesKeys = ControlLlaves::pendientes($ingreso);
                $hayPendientesKeys = $pendientesKeys > 0;

                $pendientesAlquiler = Db::col("
                    SELECT count(*) as total
                    FROM consumos
                    WHERE ingreso_id = ?
                    AND tipo = 'ALQUILER'
                    AND estado_alquiler = 'EN_USO'
                ", [$ingreso['id']]);
                $hayPendientesAlquiler = $pendientesAlquiler > 0;

                $permitirPendientes = !empty($input['permitir_pendientes']);

                if ($hayPendientesAlquiler && !$permitirPendientes && empty($input['devolver_todo'])) {
                    $msg = 'No se puede cobrar: ';
                    if ($hayPendientesKeys) {
                        $msg .= "$pendientesKeys llave(s) pendiente(s). ";
                    }
                    if ($hayPendientesAlquiler) {
                        $msg .= "$pendientesAlquiler prenda(s) pendiente(s).";
                    }
                    throw ApiException::make($msg, 400);
                }

                $cliente = Db::one('SELECT * FROM clientes WHERE id = ?', [$ingreso['cliente_id']]);

                $descuento = (float) ($input['descuento'] ?? 0);
                $cargoPerdida = (float) ($input['cargo_perdida'] ?? 0);
                $recargoPenalidad = (float) ($input['recargo_penalidad'] ?? 0);
                $penalidadLlaves=(float)$ingreso['penalidad_llaves'];
                $itemsPerdidos = $input['items_perdidos'] ?? [];
                if($ingreso['estado']==='PENDIENTE_DEVOLUCION') {
                    if($descuento!=0 || $cargoPerdida!=0 || $recargoPenalidad!=0) throw ApiException::make('La cuenta ya fue cobrada. Los cambios de importe requieren ajustar su comprobante.',409);
                    $descuento=(float)$ingreso['descuento'];
                    $recargoPenalidad=max(0,(float)$ingreso['penalidad']-$penalidadLlaves);
                }

                if($penalidadLlaves>0) {
                    foreach(Db::all("SELECT e.penalidad,a.codigo FROM llave_eventos e JOIN llave_asignaciones a ON a.id=e.asignacion_id WHERE e.ingreso_id=? AND e.tipo='PERDIDA' AND e.cobro_bloqueado=0 AND e.penalidad>0",[$ingreso['id']]) as $perdida) {
                        $itemsPerdidos[]=['tipo'=>'LLAVE','nombre'=>'Llave '.$perdida['codigo'].' extraviada','cantidad'=>1,'precio_unitario'=>(float)$perdida['penalidad'],'total'=>(float)$perdida['penalidad']];
                    }
                }


                /*
                 * [A4] Los tres importes manuales entran sin validar.
                 *
                 * Los tres se suman —o restan— al total, y los tres los teclea
                 * una persona. Un signo equivocado no da error: **un descuento
                 * negativo SUBE la cuenta**, y una penalidad negativa la baja.
                 * Es decir, el mismo campo servía para cobrar de más o para
                 * hacer un descuento encubierto sin que se llame descuento.
                 *
                 * Lo que NO se resuelve aquí: siguen sin motivo ni responsable.
                 * `boletas` no tiene columnas para eso —solo `motivo_anulacion`,
                 * que es de otra cosa— y añadirlas es la migración pendiente del
                 * cargo por pérdida. Esto cierra el signo, no la trazabilidad.
                 */
                $manuales = [
                    'descuento'         => $descuento,
                    'cargo_perdida'     => $cargoPerdida,
                    'recargo_penalidad' => $recargoPenalidad,
                ];
                foreach ($manuales as $campo => $valor) {
                    if ($valor < 0) {
                        throw ApiException::make("El campo '$campo' no puede ser negativo", 422);
                    }
                }

                $cargosAntesDeDescuento = (float) $ingreso['subtotal_acceso']
                    + (float) $ingreso['subtotal_consumos']
                    + (float) $ingreso['subtotal_servicios']
                    + $recargoPenalidad + $penalidadLlaves
                    + $cargoPerdida;

                /*
                 * [A4] Un descuento mayor que la cuenta es un error de tecleo.
                 *
                 * Antes se aceptaba: `$totalBruto` quedaba negativo y el
                 * `max(0, …)` de abajo lo escondía dejando la cuenta a cero. El
                 * cliente se iba sin pagar y el registro no delataba nada raro.
                 */
                if ($descuento > $cargosAntesDeDescuento + 0.005) {
                    throw ApiException::make(
                        'El descuento (S/ ' . number_format($descuento, 2)
                        . ') supera el total de la cuenta (S/ '
                        . number_format($cargosAntesDeDescuento, 2) . ')',
                        422
                    );
                }

                $totalBruto = $cargosAntesDeDescuento - $descuento;
                if (!empty($ingreso['pagos_separados']) && $totalBruto < (float) $ingreso['monto_pagado_inicio'] - 0.005) {
                    throw ApiException::make('El total no puede ser menor que lo ya pagado: existe un importe por devolver.', 422);
                }
                /*
                 * DIVERGENCIA DELIBERADA [D-28]: lo ya pagado se descuenta SIEMPRE,
                 * sin mirar el flag `pagado_inicio`.
                 *
                 * `monto_pagado_inicio` no es «lo pagado al entrar»: es lo pagado en
                 * total, porque este mismo método le SUMA lo cobrado unas líneas más
                 * abajo. En cambio `pagado_inicio` solo se escribe al abrir la cuenta
                 * (`IngresosController::crearIngreso`) y nadie lo actualiza después.
                 *
                 * Consecuencia medida: una cuenta sin adelanto cobrada con
                 * `permitir_pendientes` quedaba en PENDIENTE_DEVOLUCION con el importe
                 * en `monto_pagado_inicio` y el flag todavía en 0. Al volver el cliente
                 * con la llave, el segundo checkout entraba por la rama del `else`
                 * —la guarda de reentrada de arriba solo mira FINALIZADO/CERRADO— y
                 * cobraba el total OTRA VEZ. Cuatro cuentas de la base tienen dos
                 * boletas idénticas no anuladas por esto: ING-2026-00351 (102,50 ×2),
                 * ING-2026-00419 (47,50 ×2), ING-2026-01118 (35,00 ×2) e
                 * ING-2026-00357 (6,00 ×2). S/ 191 cobrados de más.
                 *
                 * Restar siempre es además lo que la columna significa. Para una cuenta
                 * normal `monto_pagado_inicio` vale 0 y restar cero no cambia nada:
                 * ninguna cuenta ACTIVA de la base tiene el flag a 0 con importe > 0.
                 */
                $totalPagar = max(0, $totalBruto - (float) $ingreso['monto_pagado_inicio']);

                /*
                 * [A3] Quién cobra sale del token, no del cuerpo.
                 *
                 * Era `$input['usuario_id'] ?? 1`, en dos sitios: para elegir la
                 * sesión de caja y para firmar la boleta. En `boletas.usuario_id`
                 * esa columna es lo único que dice quién hizo la venta, y
                 * cualquiera podía ponerle el número que quisiera.
                 *
                 * Mismo criterio que ya se aplicó a caja. El middleware de la
                 * ruta exige además rol de Recepción o Administrador.
                 */
                $usuarioId = Actor::autenticado();

                /*
                 * LA sesión abierta, sea de quien sea: una caja física y sin
                 * turnos (ficha 09). Antes buscaba la del usuario que dijera el
                 * cuerpo y caía en «cualquiera abierta» si no la encontraba;
                 * como todas las sesiones del histórico son del usuario 1, el
                 * resultado es el mismo y el camino ahora es uno solo.
                 */
                $sesion = Db::one("SELECT id FROM sesiones_caja WHERE estado = 'ABIERTA' ORDER BY id DESC LIMIT 1");

                if (!$sesion) {
                    throw ApiException::make(
                        'No se puede realizar el cobro: La CAJA está CERRADA. Debe abrir caja para procesar ventas.', 422);
                }
                $sesionCajaId = $sesion['id'];

                /*
                 * [D-13] Correlativo sin bloqueo. `MAX(numero)` dentro de la
                 * transacción pero sin `FOR UPDATE`: dos cobros a la vez leen el
                 * mismo máximo. Se conserva; ponerle un `FOR UPDATE` cambiaría el
                 * comportamiento bajo concurrencia y merece su propia decisión.
                 */
                $serie = 'B001';
                $maxNumero = Db::col('SELECT MAX(numero) FROM boletas WHERE serie = ?', [$serie]);
                $numero = $maxNumero ? ((int) $maxNumero + 1) : 1;

                /*
                 * [D-11] Aquí el legacy arma el correlativo con formato:
                 *
                 *     $numeroBoleta = "$serie-" . str_pad($numero, 8, '0', STR_PAD_LEFT);
                 *
                 * y unas líneas más abajo lo pisa con null antes de devolverlo.
                 * No se reproduce el cálculo muerto: la respuesta lleva null, que
                 * es lo observable. El número correcto sí queda en la base, y
                 * `getBoletaDetail` lo reconstruye como `numero_boleta`.
                 */

                $montoEfectivoInput = (float) ($input['monto_efectivo'] ?? 0);
                $montoYape = (float) ($input['monto_yape'] ?? 0);
                if ($montoEfectivoInput < 0 || $montoYape < 0 || $montoYape > $totalPagar + 0.005) {
                    throw ApiException::make('Revise los importes: no pueden ser negativos ni pagar por Yape más que el saldo.', 422);
                }

                /*
                 * DIVERGENCIA DELIBERADA [D-12]: Plin, transferencia y tarjeta
                 * están RETIRADOS.
                 *
                 * `boletas.metodo_pago` es `enum('EFECTIVO','YAPE','MIXTO')`. El
                 * legacy podía calcular `'PLIN'`, `'TRANSFERENCIA'` o `'TARJETA'`
                 * y, como MySQL no corre en modo estricto, los guardaba como
                 * CADENA VACÍA. Después `cambiarMonto()` resolvía la columna con
                 * un `match($metodo)` que con `''` cae al default y movía el
                 * dinero a `monto_efectivo`: un cobro con tarjeta acababa
                 * contabilizado como billetes que deberían estar en el cajón.
                 *
                 * Por decisión del responsable no se van a usar esos medios, así
                 * que en vez de ampliar el enum se cierra el camino. Y se cierra
                 * RUIDOSAMENTE: si llega un importe en alguno de los tres se
                 * rechaza la petición, en lugar de aceptarla y corromper el dato.
                 *
                 * Las columnas `monto_plin`, `monto_transferencia` y
                 * `monto_tarjeta` se conservan —están a 0 en las 1.654 boletas— y
                 * la boleta las sigue guardando a cero. Borrarlas es otra decisión.
                 */
                $noUsados = ['monto_plin' => 'Plin', 'monto_transferencia' => 'transferencia', 'monto_tarjeta' => 'tarjeta'];
                foreach ($noUsados as $campo => $nombre) {
                    if ((float) ($input[$campo] ?? 0) != 0.0) {
                        throw ApiException::make(
                            "El cobro por $nombre no está habilitado en este sistema", 422);
                    }
                }

                $montoPlin = 0.0;
                $montoTransferencia = 0.0;
                $montoTarjeta = 0.0;

                $totalDigital = $montoYape;
                $montoInputTotal = $montoEfectivoInput + $totalDigital;

                /*
                 * El cobro tiene que cubrir el total. Antes no se comprobaba.
                 *
                 * Se leían los importes, se calculaba el vuelto SOLO si sobraba,
                 * y si faltaba no pasaba nada: la boleta se emitía por
                 * `$totalPagar` con menos dinero registrado en las columnas de
                 * pago. Un cobro de 100 con 50 dejaba una venta de 100 y 50 en
                 * el cajón.
                 *
                 * Y el arqueo NO lo delata: `calcularEfectivoEsperado()` suma
                 * `monto_efectivo` de las boletas, así que espera justo los 50
                 * que hay. La caja cuadra y el faltante queda como venta
                 * fantasma —el peor tipo de error, el que no deja rastro—.
                 *
                 * El frontend ya lo impedía (`CheckoutModal`, «El monto pagado
                 * es insuficiente»), pero eso protege la pantalla, no la
                 * operación: la ficha 02 lo dice con esas palabras.
                 *
                 * Media centésima de tolerancia por el redondeo de los flotantes;
                 * el frontend usa el mismo criterio.
                 */
                if ($montoInputTotal < $totalPagar - 0.005) {
                    throw ApiException::make(
                        'El cobro no cubre el total: faltan S/ '
                        . number_format($totalPagar - $montoInputTotal, 2),
                        422
                    );
                }

                $vuelto = 0;
                if ($montoInputTotal > $totalPagar) {
                    $vuelto = $montoInputTotal - $totalPagar;
                }

                // El vuelto se descuenta SIEMPRE del efectivo, aunque el exceso
                // lo haya puesto un medio digital.
                $montoEfectivo = max(0, $montoEfectivoInput - $vuelto);

                /*
                 * Solo puede salir EFECTIVO, YAPE o MIXTO: los tres valores que
                 * el enum admite. Las ramas de PLIN, TRANSFERENCIA y TARJETA se
                 * retiraron con el resto de esos medios de pago (ver arriba).
                 */
                $metodoPago = 'EFECTIVO';
                if ($totalPagar > $montoEfectivo && $montoEfectivo > 0) {
                    $metodoPago = 'MIXTO';
                } elseif ($totalDigital >= $totalPagar && $montoYape > 0) {
                    $metodoPago = 'YAPE';
                }

                $boletaId = null;

                // Si ya se pagó al entrar y no queda saldo, no se emite boleta.
                $shouldGenerateBoleta = true;
                if ($ingreso['estado'] === 'PENDIENTE_DEVOLUCION') {
                    if ($totalPagar > 0.005) {
                        throw ApiException::make('La cuenta ya tiene un comprobante y presenta un saldo nuevo. Se requiere una corrección antes de continuar.', 409);
                    }
                    $shouldGenerateBoleta = false;
                }
                if (empty($ingreso['pagos_separados']) && !empty($ingreso['pagado_inicio']) && $totalPagar <= 0) {
                    $shouldGenerateBoleta = false;
                }

                if ($shouldGenerateBoleta) {
                    $detallePerdidas = !empty($itemsPerdidos) ? json_encode($itemsPerdidos) : null;
                    $totalBoleta = !empty($ingreso['pagos_separados']) ? $totalBruto : $totalPagar;
                    $subtotalBase = $totalBoleta / self::DIVISOR_IGV;

                    $boletaId = Db::insert('
                        INSERT INTO boletas (
                            serie, numero, ingreso_id,
                            cliente_nombre, cliente_dni, cliente_direccion,
                            subtotal, total,
                            cargo_perdida, detalle_perdidas,
                            metodo_pago, monto_efectivo, monto_yape, monto_plin, monto_transferencia, monto_tarjeta,
                            sesion_caja_id, usuario_id, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
                    ', [
                        $serie,
                        $numero,
                        $ingreso['id'],
                        $cliente['nombre_completo'] ?? 'Cliente General',
                        $cliente['dni'] ?? '',
                        $cliente['direccion'] ?? '',
                        $subtotalBase,
                        $totalBoleta,
                        $cargoPerdida + $penalidadLlaves,
                        $detallePerdidas,
                        $metodoPago,
                        $montoEfectivo,
                        $montoYape,
                        $montoPlin,
                        $montoTransferencia,
                        $montoTarjeta,
                        $sesionCajaId,
                        $usuarioId,
                    ]);

                    /*
                     * FACTURACIÓN ELECTRÓNICA — se deja en cola, no se emite.
                     *
                     * Aquí dentro seguimos con la fila de `ingresos` bloqueada
                     * por el `FOR UPDATE` de arriba. Llamar a una API remota en
                     * este punto tendría la caja esperando y, peor, un fallo de
                     * SUNAT revertiría un cobro que ya ocurrió físicamente.
                     *
                     * Lo único que se escribe es la marca. Si el proceso muere
                     * en el siguiente milisegundo, el barrido del cron la
                     * encuentra. La emisión de verdad ocurre tras el COMMIT.
                     *
                     * Con el módulo apagado no se escribe nada y la boleta queda
                     * exactamente como siempre: `sunat_estado` a NULL.
                     */
                    if ($this->emisor()->habilitada()) {
                        $emitirComprobante
                            ? $this->emisor()->encolar((int) $boletaId)
                            : $this->emisor()->omitir((int) $boletaId);
                    }
                }

                $nuevoEstado = ($hayPendientesKeys || $hayPendientesAlquiler) ? 'PENDIENTE_DEVOLUCION' : 'FINALIZADO';

                if (!empty($input['devolver_todo'])) {
                    $nuevoEstado = 'FINALIZADO';
                }

                // DESVIACIÓN DELIBERADA: el legacy escribe una línea en
                // `backend/checkout_debug.log` en CADA cobro, con
                // `file_put_contents(..., FILE_APPEND)`. No se porta: es
                // depuración olvidada, y un fichero que crece sin límite.

                Db::run('
                    UPDATE ingresos
                    SET estado = ?,
                        fecha_salida = NOW(),
                        penalidad = ?,
                        descuento = ?,
                        sesion_caja_id = ?,
                        metodo_pago = ?,
                        monto_pagado_inicio = COALESCE(monto_pagado_inicio, 0) + ?
                    WHERE id = ?
                ', [
                    $nuevoEstado,
                    $recargoPenalidad + $cargoPerdida + $penalidadLlaves,
                    $descuento,
                    $sesionCajaId,
                    $metodoPago,
                    /*
                     * DIVERGENCIA DELIBERADA: el vuelto ya no se cuenta como
                     * cobrado.
                     *
                     * El legacy sumaba el input ÍNTEGRO, así que pagar con 100
                     * una cuenta de 37 registraba 100 cobrados en el ingreso. Se
                     * detectaron 12 ingresos así en los datos reales; por
                     * decisión del responsable NO se corrigen hacia atrás.
                     */
                    ($montoEfectivo + $totalDigital),
                    $ingreso['id'],
                ]);

                // Los servicios se finalizan SIEMPRE, incluso si quedan prendas
                // pendientes y el ingreso se queda en PENDIENTE_DEVOLUCION.
                Db::run("UPDATE servicios_activos SET estado = 'FINALIZADO' WHERE ingreso_id = ?", [$ingreso['id']]);

                if ($nuevoEstado === 'FINALIZADO') {
                    Db::run("UPDATE consumos SET estado_alquiler = 'DEVUELTO' WHERE ingreso_id = ? AND tipo = 'ALQUILER' AND estado_alquiler = 'EN_USO'",
                        [$ingreso['id']]);

                    if (!empty($ingreso['reserva_id'])) {
                        Db::run("UPDATE reservas SET estado = 'COMPLETADA' WHERE id = ?", [$ingreso['reserva_id']]);
                    }
                }

                return [
                    'boleta_id'       => $boletaId ? (int) $boletaId : null,
                    // Siempre null. Ver [D-11] arriba.
                    'numero'          => null,
                    'total'           => $totalPagar,
                    'boleta_generada' => (bool) $boletaId,
                ];
            });

            /*
             * El cobro ya está confirmado. A partir de aquí nada puede tumbarlo.
             *
             * La emisión electrónica se intenta una vez, en caliente, para que
             * el cajero pueda entregar el comprobante en el momento. Si la API
             * tarda, rechaza o no está, la boleta se queda en cola y el barrido
             * la recoge: `emitir()` no lanza nunca y el cobro se devuelve igual.
             */
            if ($resultado['boleta_id'] && $this->emisor()->habilitada()) {
                $resultado['sunat'] = $emitirComprobante
                    ? $this->emisor()->emitir((int) $resultado['boleta_id'])
                    // Sin emisión, pero se devuelve el estado igual: así el
                    // frontend puede decir «cobro sin comprobante» en vez de
                    // callarse, que es lo que haría si no llegara nada.
                    : $this->emisor()->estado((int) $resultado['boleta_id']);
            }

            return Legacy::success($resultado, 201);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al procesar el checkout: ' . Db::mensajeDriver($e), 500);
        }
    }

    /**
     * GET /facturacion — si el módulo está activo, y con qué serie.
     *
     * Lo pregunta el modal de cobro para decidir si enseña el interruptor de
     * comprobante. Sin esto tendría que enseñarlo siempre, y un interruptor que
     * no hace nada porque el módulo está apagado es peor que no tenerlo.
     *
     * NO devuelve credenciales. Solo lo que el navegador necesita para pintar.
     */
    public function facturacionEstado(): JsonResponse
    {
        if (!auth('api')->id()) {
            throw ApiException::make('No autenticado', 401);
        }

        return Legacy::success([
            'habilitada' => $this->emisor()->habilitada(),
            'serie'      => (string) config('facturacion.serie'),
        ]);
    }

    /**
     * GET /boletas/sunat?id=N — estado de la emisión electrónica.
     *
     * El frontend lo consulta después del cobro: el envío a SUNAT es asíncrono
     * también del lado de la API, así que el `aceptado` llega más tarde que el
     * número de comprobante.
     */
    public function sunatEstado(Request $request): JsonResponse
    {
        if (!auth('api')->id()) {
            throw ApiException::make('No autenticado', 401);
        }

        $id = (int) ($request->query('id') ?? 0);

        if ($id <= 0) {
            throw ApiException::make('ID de boleta requerido', 422);
        }

        $estado = $this->emisor()->estado($id);

        if ($estado === []) {
            throw ApiException::make('Boleta no encontrada', 404);
        }

        // Si sigue en vuelo, se aprovecha la consulta para pedirle el veredicto
        // a la API. Es lo que hace que la pantalla pase de «enviado» a
        // «aceptado» sin esperar al cron.
        if (in_array($estado['sunat_estado'] ?? '', ['pendiente', 'enviado'], true) && !empty($estado['sunat_id'])) {
            $this->emisor()->refrescar($id);
            $estado = $this->emisor()->estado($id);
        }

        return Legacy::success($estado);
    }

    /**
     * GET /boletas/sunat/listado?inicio=&fin= — el estado SUNAT de todo un rango.
     *
     * Existe para que «Ventas y comprobantes» pueda enseñar en qué anda cada
     * boleta y filtrar por ello, sin pedir `/boletas/sunat?id=N` ochocientas
     * veces.
     *
     * NO se añadió a `/reportes/detalle-movimientos`, que sería lo natural,
     * porque aquella ruta estaba en el manifiesto del arnés de contrato y
     * nombrar ahí las columnas `sunat_*` habría atado el contrato del sistema
     * anterior a esta migración. El arnés ya no está, así que hoy podrían
     * fusionarse; se mantienen separadas porque la pantalla las cruza por `id`
     * y, si la segunda consulta falla, la tabla sigue funcionando igual que
     * antes de que existiera el módulo.
     *
     * Sin rol, igual que `sunatEstado`: quien cobra necesita ver y reimprimir el
     * comprobante. `sunat_mensaje` no viaja —el detalle del error ya lo da
     * `/boletas/sunat?id=N` al abrir el ticket— y son ~1.600 filas por mes.
     */
    public function sunatListado(Request $request): JsonResponse
    {
        if (!auth('api')->id()) {
            throw ApiException::make('No autenticado', 401);
        }

        // Sin las columnas no hay nada que contar, y preguntarlo evita un 500 en
        // cada carga de la pantalla contra una base sin migrar — que es
        // exactamente el estado en el que el harness deja `sauna_qa`.
        if (!$this->columnasSunatPresentes()) {
            return Legacy::success(['disponible' => false, 'boletas' => []]);
        }

        // Mismo formato que `ReporteController::rango()` a propósito: las dos
        // consultas de esa pantalla tienen que cubrir exactamente las mismas
        // filas o los contadores de los filtros mentirían.
        $inicio = ($request->query('inicio') ?? date('Y-m-01')) . ' 00:00:00';
        $fin = ($request->query('fin') ?? date('Y-m-d')) . ' 23:59:59';

        $boletas = Db::all('
            SELECT id, sunat_id, sunat_estado, sunat_numero
            FROM boletas
            WHERE created_at BETWEEN ? AND ?
              AND anulada = 0
            ORDER BY created_at DESC
        ', [$inicio, $fin]);

        return Legacy::success(['disponible' => true, 'boletas' => $boletas]);
    }

    /**
     * ¿Está aplicada la migración `boletas_datos_sunat`?
     *
     * Por el esquema y no con `SHOW COLUMNS`: las pruebas corren sobre SQLite,
     * donde esa sentencia no existe.
     */
    private function columnasSunatPresentes(): bool
    {
        return \Illuminate\Support\Facades\Schema::hasColumn('boletas', 'sunat_estado');
    }

    /**
     * POST /boletas/sunat/reintentar — fuerza un intento de emisión.
     *
     * Solo ADMINISTRADOR —el rol lo exige el middleware de la ruta—, y no por
     * capricho: el estado `revisar` significa «puede que el comprobante ya
     * exista y no lo sepamos». Reintentar sin comprobarlo en el panel de
     * facturación crea un duplicado, y un duplicado ante SUNAT solo se quita
     * con un resumen de anulación.
     */
    public function sunatReintentar(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?? [];
        $id = (int) ($input['id'] ?? $request->query('id') ?? 0);

        if ($id <= 0) {
            throw ApiException::make('ID de boleta requerido', 422);
        }

        $boleta = Db::one('SELECT id, sunat_id, sunat_estado FROM boletas WHERE id = ?', [$id]);

        if (!$boleta) {
            throw ApiException::make('Boleta no encontrada', 404);
        }

        if (!empty($boleta['sunat_id'])) {
            // Ya tiene comprobante: lo que procede es refrescar su estado, no
            // emitir otro.
            $this->emisor()->refrescar($id);

            return Legacy::success($this->emisor()->estado($id));
        }

        if (!$this->emisor()->habilitada()) {
            throw ApiException::make('La facturación electrónica no está activada.', 422);
        }

        /*
         * `revisar` significa «la petición salió y no sabemos si creó el
         * comprobante». Reemitir sin más sería exactamente el duplicado que ese
         * estado existe para evitar, así que primero se BUSCA: si el documento
         * está en la API, se adopta y aquí se acaba.
         *
         * Ocurrió de verdad el 2026-08-21 y por eso está escrito: un reintento
         * a ciegas dejó `B001-000076` y `B001-000077` para el mismo cobro.
         */
        if (($boleta['sunat_estado'] ?? '') === 'revisar' && $this->emisor()->conciliarPendiente($id)) {
            return Legacy::success($this->emisor()->estado($id));
        }

        /*
         * `revisar` y `error` son estados terminales: el barrido no los toca. Un
         * reintento manual es justo la forma de sacarlas de ahí, así que se
         * devuelven a la cola —y se reinicia el contador de intentos, porque
         * quien pulsa el botón ya ha mirado qué pasaba—.
         */
        Db::run("UPDATE boletas SET sunat_estado = 'pendiente', sunat_intentos = 0 WHERE id = ?", [$id]);

        return Legacy::success($this->emisor()->emitir($id));
    }

    /**
     * GET /boletas/sunat/pdf?id=N — la representación impresa que da la API.
     *
     * El PDF lo descarga ESTE backend y lo reenvía. La alternativa —que el
     * navegador llame directamente a la API— exigiría mandarle el `api_secret`
     * al frontend, que es exactamente lo que no puede ocurrir.
     */
    public function sunatPdf(Request $request): mixed
    {
        if (!auth('api')->id()) {
            throw ApiException::make('No autenticado', 401);
        }

        $id = (int) ($request->query('id') ?? 0);
        $boleta = $id > 0 ? Db::one('SELECT sunat_id, sunat_numero FROM boletas WHERE id = ?', [$id]) : null;

        if (!$boleta) {
            throw ApiException::make('Boleta no encontrada', 404);
        }

        if (empty($boleta['sunat_id'])) {
            throw ApiException::make('Esta boleta todavía no tiene comprobante electrónico.', 409);
        }

        $formato = (string) $request->query('formato', (string) config('facturacion.formato_pdf'));

        if (!in_array($formato, ['a4', 'a5', 'ticket-80', 'ticket-58'], true)) {
            throw ApiException::make('Formato de impresión no válido', 422);
        }

        $pdf = app(\App\Support\Sunat\ClienteApi::class)->descargarPdf((int) $boleta['sunat_id'], $formato);

        if ($pdf === null) {
            throw ApiException::make('El PDF todavía no está disponible. Inténtalo en unos segundos.', 409);
        }

        $nombre = ($boleta['sunat_numero'] ?: 'boleta') . '.pdf';

        return response($pdf, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'inline; filename="' . $nombre . '"',
        ]);
    }

    /** El emisor, resuelto por el contenedor para poder falsearlo en pruebas. */
    private function emisor(): EmisorBoletas
    {
        return app(EmisorBoletas::class);
    }

    /**
     * GET /boletas/detalle?id=N
     *
     * CUIDADO con el SELECT: termina en `i.*`, y `boletas` e `ingresos` comparten
     * nombres de columna (`id`, `created_at`, `metodo_pago`, `monto_efectivo`,
     * `monto_yape`, `subtotal_acceso`…). En PDO gana la última, así que
     * `cabecera.id` es el id del INGRESO, no el de la boleta. El alias
     * `b.created_at as creado_at` existe justo por eso. El orden de las columnas
     * es parte del contrato: no tocar.
     */
    public function getBoletaDetail(Request $request): JsonResponse
    {
        /*
         * DIVERGENCIA DELIBERADA: exige sesión.
         *
         * El legacy responde 200 a cualquiera. Como el `id` es un correlativo,
         * bastaba iterar del 1 al 1.654 para llevarse **1.185 boletas con 965
         * DNIs distintos**, nombres completos e importes. En Perú el DNI es dato
         * sensible, y esto estaba abierto en producción.
         *
         * No hace falta rol: cualquier empleado con sesión puede consultar una
         * boleta, que es lo que necesita para imprimirla o revisarla.
         *
         * Comprobado que NO rompe la impresión: `/boleta/:id` siempre se abre
         * desde dentro del sistema con `window.open(..., '_blank')`, y esa
         * pestaña comparte el `localStorage`, así que lleva el token.
         *
         * Si algún día hay que compartir el enlace con un cliente, la solución
         * no es reabrirlo: es darle a la boleta un identificador imposible de
         * adivinar en vez del correlativo.
         */
        if (!auth('api')->id()) {
            throw ApiException::make('No autenticado', 401);
        }

        $id = $request->query('id');
        if (!$id) {
            throw ApiException::make('ID de boleta requerido', 422);
        }

        $boleta = Db::one("
            SELECT b.*,
                   b.created_at as creado_at,
                   CONCAT(b.serie, '-', LPAD(b.numero, 8, '0')) as numero_boleta,
                   i.pagado_inicio, i.monto_pagado_inicio,
                   i.subtotal_acceso,
                   i.*,
                   b.total AS comprobante_total,
                   b.monto_efectivo AS cobrado_salida_efectivo,
                   b.monto_yape AS cobrado_salida_yape
            FROM boletas b
            JOIN ingresos i ON b.ingreso_id = i.id
            WHERE b.id = ?
        ", [$id]);

        if (!$boleta) {
            throw ApiException::make('Boleta no encontrada', 404);
        }

        if (!empty($boleta['pagos_separados'])) {
            $adelanto = Db::one('SELECT COALESCE(SUM(efectivo), 0) efectivo, COALESCE(SUM(yape), 0) yape FROM ingreso_anticipos WHERE ingreso_id = ? AND anulado = 0', [$boleta['ingreso_id']]);
            $boleta['pagado_al_ingresar'] = (float) $adelanto['efectivo'] + (float) $adelanto['yape'];
            $boleta['pagado_al_salir'] = (float) $boleta['cobrado_salida_efectivo'] + (float) $boleta['cobrado_salida_yape'];
            $boleta['efectivo_total_cobrado'] = (float) $adelanto['efectivo'] + (float) $boleta['cobrado_salida_efectivo'];
            $boleta['yape_total_cobrado'] = (float) $adelanto['yape'] + (float) $boleta['cobrado_salida_yape'];
        }

        $tarifasList = Db::all('SELECT categoria, precio FROM tarifas WHERE activo = 1');

        $items = [];
        $accessItems = [];

        if (!empty($boleta['tarifas_normalizadas'])) {
            $accessItems=\App\Support\TarifasIngreso::lineas((int)$boleta['ingreso_id']);
        } elseif (!empty($boleta['pagos_separados'])) {
            $accessItems = Db::all('SELECT descripcion, cantidad, precio FROM ingreso_acceso_detalles WHERE ingreso_id = ? ORDER BY id', [$boleta['ingreso_id']]);
        } elseif (array_key_exists('tarifas_normalizadas',$boleta)) {
            // El total antiguo sí se conoce; sus precios unitarios no se inventan.
            $accessItems=[];
        } else foreach ($tarifasList as $t) {
            $key = TarifaColumnas::paraCategoria($t['categoria']);
            $qty = (int) ($boleta[$key] ?? 0);
            if ($qty > 0) {
                $accessItems[] = [
                    'descripcion' => 'ACCESO ' . strtoupper($t['categoria']),
                    'cantidad'    => $qty,
                    'precio'      => (float) $t['precio'],
                ];
            }
        }

        if (empty($accessItems) && $boleta['subtotal_acceso'] > 0) {
            $items[] = [
                'descripcion' => 'Acceso Local',
                'cantidad'    => 1,
                'precio'      => (float) $boleta['subtotal_acceso'],
            ];
        } else {
            $items = array_merge($items, $accessItems);
        }

        $otrosItems = Db::all("
            SELECT
                CASE
                    WHEN co.tipo = 'SERVICIO' THEN CONCAT(p.nombre, ' (Servicio)')
                    ELSE p.nombre
                END as descripcion,
                co.cantidad,
                co.precio_unitario as precio
            FROM consumos co
            JOIN productos p ON co.producto_id = p.id
            WHERE co.ingreso_id = ?
        ", [$boleta['ingreso_id']]);

        $items = array_merge($items, $otrosItems);

        if (!empty($boleta['detalle_perdidas'])) {
            $perdidas = json_decode($boleta['detalle_perdidas'], true);
            if (is_array($perdidas)) {
                foreach ($perdidas as $perdido) {
                    $items[] = [
                        'descripcion' => '⚠️ PÉRDIDA: ' . ($perdido['nombre'] ?? 'Item perdido'),
                        'cantidad'    => (int) ($perdido['cantidad'] ?? 1),
                        'precio'      => (float) ($perdido['precio_unitario'] ?? 0),
                        'es_perdida'  => true,
                    ];
                }
            }
        }

        return Legacy::success([
            'cabecera' => $boleta,
            'items'    => $items,
        ]);
    }

    /**
     * POST /boletas/anular
     *
     * El `id` que manda el frontend es el **ingreso_id**, no el de la boleta, y
     * el UPDATE no lleva `LIMIT`: anula TODAS las boletas del ingreso. Tampoco
     * comprueba cuántas filas tocó, así que anular un ingreso inexistente
     * responde «Boleta anulada» igual.
     */
    public function anular(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?? [];
        $id = $input['id'] ?? null;
        $motivo = $input['motivo'] ?? 'Anulación por admin';

        if (!$id) {
            throw ApiException::make('ID requerido', 422);
        }

        try {
            $this->exigirAdminSiLaCajaEstaCerrada($id);

            \Illuminate\Support\Facades\DB::transaction(function () use ($id, $motivo): void {
                Db::run('UPDATE boletas SET anulada = 1, motivo_anulacion = ?, anulada_at = NOW() WHERE ingreso_id = ?',
                    [$motivo, $id]);

                $this->markSolicitudAsCompleted($id);
            });

            return Legacy::success(['message' => 'Boleta anulada']);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make(Db::mensajeDriver($e), 500);
        }
    }

    /**
     * POST /boletas/cambiar-metodo
     *
     * Mueve el importe íntegro a la columna del método elegido.
     *
     * DIVERGENCIA DELIBERADA [D-12]: solo se aceptan los tres valores del enum.
     * El legacy escribía en la columna lo que le mandaran, así que un cliente
     * podía enviar `TARJETA` y dejarla en cadena vacía sin que nada avisara —era
     * el único camino de ese fallo alcanzable desde fuera, porque la pantalla de
     * cobro nunca ofreció esos métodos—.
     */
    public function cambiarMetodo(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?? [];
        $id = $input['id'] ?? null;
        $metodo = $input['metodo'] ?? 'EFECTIVO';

        if (!$id) {
            throw ApiException::make('ID requerido', 422);
        }

        if (!in_array($metodo, ['EFECTIVO', 'YAPE', 'MIXTO'], true)) {
            throw ApiException::make(
                "Método de pago no válido: solo EFECTIVO, YAPE o MIXTO", 422);
        }

        try {
            $this->exigirAdminSiLaCajaEstaCerrada($id);

            \Illuminate\Support\Facades\DB::transaction(function () use ($id, $metodo): void {
                $boleta = Db::one('SELECT total FROM boletas WHERE ingreso_id = ? AND anulada = 0', [$id]);

                if (!$boleta) {
                    throw ApiException::make('Boleta no encontrada para este ingreso', 404);
                }

                $total = $boleta['total'];

                $efectivo = $metodo === 'EFECTIVO' ? $total : 0;
                $yape = $metodo === 'YAPE' ? $total : 0;
                $plin = $metodo === 'PLIN' ? $total : 0;
                $transf = $metodo === 'TRANSFERENCIA' ? $total : 0;
                $tarjeta = $metodo === 'TARJETA' ? $total : 0;

                // Sin `anulada = 0`: toca también las boletas ya anuladas.
                Db::run('
                    UPDATE boletas
                    SET metodo_pago = ?,
                        monto_efectivo = ?, monto_yape = ?, monto_plin = ?, monto_transferencia = ?, monto_tarjeta = ?
                    WHERE ingreso_id = ?
                ', [$metodo, $efectivo, $yape, $plin, $transf, $tarjeta, $id]);

                Db::run('
                    UPDATE ingresos
                    SET metodo_pago = ?, monto_efectivo = ?, monto_yape = ?
                    WHERE id = ?
                ', [$metodo, $efectivo, $yape, $id]);

                $this->markSolicitudAsCompleted($id);
            });

            return Legacy::success(['message' => 'Método de pago actualizado']);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make(Db::mensajeDriver($e), 500);
        }
    }

    /**
     * POST /boletas/cambiar-monto
     *
     * La rebaja se contabiliza como **descuento** en el ingreso:
     * `descuento += (importe_anterior − importe_nuevo)`. Si en vez de rebajar se
     * SUBE el importe, la diferencia es negativa y el descuento del ingreso se
     * vuelve negativo también. Se conserva.
     */
    public function cambiarMonto(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?? [];
        $id = $input['id'] ?? null;
        $nuevoMonto = (float) ($input['monto'] ?? 0);

        if (!$id) {
            throw ApiException::make('ID requerido', 422);
        }
        if ($nuevoMonto < 0) {
            throw ApiException::make('Monto inválido', 422);
        }

        try {
            $this->exigirAdminSiLaCajaEstaCerrada($id);

            \Illuminate\Support\Facades\DB::transaction(function () use ($id, $nuevoMonto): void {
                $boleta = Db::one('SELECT id, total, metodo_pago FROM boletas WHERE ingreso_id = ? AND anulada = 0', [$id]);

                if (!$boleta) {
                    throw ApiException::make('Boleta no encontrada para este ingreso', 404);
                }

                $montoAnterior = (float) $boleta['total'];
                $metodo = $boleta['metodo_pago'];

                Db::run('UPDATE boletas SET total = ?, subtotal = ? WHERE id = ?',
                    [$nuevoMonto, $nuevoMonto / self::DIVISOR_IGV, $boleta['id']]);

                Db::run('UPDATE boletas SET monto_efectivo=0, monto_yape=0, monto_plin=0, monto_transferencia=0, monto_tarjeta=0 WHERE id=?',
                    [$boleta['id']]);

                /*
                 * [D-12] Si el cobro fue por tarjeta, `metodo_pago` está vacío en
                 * la base y este match cae al default: el importe se reasigna a
                 * EFECTIVO. Un cobro con tarjeta se convierte en efectivo al
                 * ajustarlo.
                 */
                // Solo quedan dos destinos posibles: el enum admite EFECTIVO,
                // YAPE y MIXTO, y MIXTO se salda en efectivo.
                $columnaMonto = $metodo === 'YAPE' ? 'monto_yape' : 'monto_efectivo';

                // El nombre de columna sale del match, no del input.
                Db::run("UPDATE boletas SET $columnaMonto = ? WHERE id=?", [$nuevoMonto, $boleta['id']]);

                $ingreso = Db::one('SELECT descuento FROM ingresos WHERE id = ?', [$id]);
                $nuevoDescuento = (float) ($ingreso['descuento'] ?? 0) + ($montoAnterior - $nuevoMonto);

                Db::run('UPDATE ingresos SET descuento = ? WHERE id = ?', [$nuevoDescuento, $id]);

                Db::run('UPDATE ingresos SET monto_efectivo=0, monto_yape=0 WHERE id=?', [$id]);

                if ($metodo === 'YAPE') {
                    Db::run('UPDATE ingresos SET monto_yape = ? WHERE id=?', [$nuevoMonto, $id]);
                } elseif ($metodo === 'EFECTIVO' || $metodo === 'MIXTO') {
                    Db::run('UPDATE ingresos SET monto_efectivo = ? WHERE id=?', [$nuevoMonto, $id]);
                }
                // Con TARJETA o PLIN el ingreso se queda con los montos a cero.

                $this->markSolicitudAsCompleted($id);
            });

            return Legacy::success(['message' => 'Monto actualizado']);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make(Db::mensajeDriver($e), 500);
        }
    }

    /**
     * GET /boletas/items?id=<ingreso_id>
     *
     * Las claves de `counts` salen de `TarifaColumnas::paraCategoria()`, así que
     * con las tarifas reales son `cantidad_ninos`, `cantidad_adolecentes`,
     * `cantidad_adultos`, `cantidad_academia` y `cantidad_se_ores`. El frontend
     * las reenvía tal cual a `updateAjusteItems`, que por eso debe escribir esas
     * mismas y no una lista fija. Ver [D-17].
     */
    public function getAjusteItems(Request $request): JsonResponse
    {
        $id = $request->query('id');
        if (!$id) {
            throw ApiException::make('ID de ingreso requerido', 422);
        }

        $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ?', [$id]);

        if (!$ingreso) {
            throw ApiException::make('Ingreso no encontrado', 404);
        }

        $counts = [];
        foreach (\App\Support\TarifasIngreso::catalogo() as $t) {
            $key = $t['clave_legacy'];
            $counts[$key] = (int) ($ingreso[$key] ?? 0);
        }

        $consumos = Db::all("
            SELECT co.*, p.nombre
            FROM consumos co
            JOIN productos p ON co.producto_id = p.id
            WHERE co.ingreso_id = ? AND co.tipo IN ('VENTA', 'ALQUILER', 'SERVICIO')
        ", [$id]);

        return Legacy::success([
            'counts'   => $counts,
            'consumos' => $consumos,
        ]);
    }

    /**
     * POST /boletas/items/update
     *
     * Reescribe los consumos del ingreso borrándolos e insertándolos de nuevo.
     * **No toca el stock en ningún momento**: borrar una venta no repone, y
     * volver a insertarla no vuelve a descontar. Es la misma familia de problemas
     * que el stock fantasma de los consumos.
     */
    public function updateAjusteItems(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true) ?? [];
        $id = $input['ingreso_id'] ?? null;
        $counts = $input['counts'] ?? null;
        $consumos = $input['consumos'] ?? [];

        if (!$id || !$counts) {
            throw ApiException::make('Datos incompletos', 422);
        }

        try {
            $this->exigirAdminSiLaCajaEstaCerrada($id);

            $nuevoTotal = \Illuminate\Support\Facades\DB::transaction(function () use ($id, $counts, $consumos) {
                foreach (\App\Support\TarifasIngreso::catalogo() as $t) {
                    if (!$t['columna_legacy'] && !empty($counts[$t['clave']])) throw ApiException::make('Esta tarifa nueva solo se puede usar en cuentas nuevas.',409);
                }
                $tarifaColMap = TarifaColumnas::mapaDePrecios();

                $newAcceso = 0;
                foreach ($tarifaColMap as $col => $precio) {
                    $newAcceso += (int) ($counts[$col] ?? 0) * $precio;
                }

                /*
                 * DIVERGENCIA DELIBERADA [D-17]: se escriben TODAS las columnas
                 * `cantidad_*`, no una lista fija de cinco.
                 *
                 * El legacy tenía los cinco nombres «canónicos» escritos a mano,
                 * mientras que `getAjusteItems` devuelve las claves que produce
                 * `TarifaColumnas::paraCategoria()`. Con las tarifas reales esas
                 * claves son `cantidad_adolecentes` y `cantidad_se_ores` —de la
                 * errata y de la ñ—, que NO estaban en la lista fija.
                 *
                 * Resultado medido: el precio se recalculaba bien pero el recuento
                 * de personas no se tocaba. Corrigiendo de 2 adolescentes y 1 señor
                 * a 5 y 3, `subtotal_acceso` pasaba de 12 a 80 y `total_personas`
                 * se quedaba en 3. Se cobraba por ocho personas y el registro decía
                 * tres.
                 *
                 * Recorrer la lista real de columnas arregla las dos mitades: lo
                 * que el frontend manda se escribe, y lo que no manda queda a cero
                 * en vez de conservar un valor viejo que `total_personas` seguiría
                 * sumando.
                 *
                 * Los nombres salen de `SHOW COLUMNS`, no del cuerpo de la
                 * petición, así que interpolarlos es seguro.
                 */
                $columnas = TarifaColumnas::columnasDeCantidad();

                $sets = [];
                $valores = [];
                foreach ($columnas as $col) {
                    $sets[] = "`$col` = ?";
                    $valores[] = (int) ($counts[$col] ?? 0);
                }

                // El descuento se pone a cero aquí y se recalcula al final.
                $valores[] = $newAcceso;
                $valores[] = $id;

                Db::run('UPDATE ingresos SET ' . implode(', ', $sets)
                    . ', subtotal_acceso = ?, descuento = 0 WHERE id = ?', $valores);

                Db::run("DELETE FROM consumos WHERE ingreso_id = ? AND tipo IN ('VENTA', 'ALQUILER', 'SERVICIO')", [$id]);

                foreach ($consumos as $c) {
                    Db::run('
                        INSERT INTO consumos (ingreso_id, producto_id, cantidad, precio_unitario, tipo)
                        VALUES (?, ?, ?, ?, ?)
                    ', [$id, $c['producto_id'], (float) $c['cantidad'], (float) $c['precio_unitario'], $c['tipo'] ?? 'VENTA']);
                }

                $newSubtotalConsumos = (float) Db::col(
                    "SELECT SUM(total) FROM consumos WHERE ingreso_id = ? AND tipo IN ('VENTA', 'ALQUILER')", [$id]);
                $newSubtotalServicios = (float) Db::col(
                    "SELECT SUM(total) FROM consumos WHERE ingreso_id = ? AND tipo = 'SERVICIO'", [$id]);

                Db::run('UPDATE ingresos SET subtotal_consumos = ?, subtotal_servicios = ? WHERE id = ?',
                    [$newSubtotalConsumos, $newSubtotalServicios, $id]);

                $inf = Db::one('
                    SELECT subtotal_acceso, subtotal_consumos, subtotal_servicios, penalidad, descuento, pagado_inicio, monto_pagado_inicio
                    FROM ingresos WHERE id = ?
                ', [$id]);

                $totalBruto = (float) $inf['subtotal_acceso']
                    + (float) $inf['subtotal_consumos']
                    + (float) $inf['subtotal_servicios']
                    + (float) $inf['penalidad']
                    - (float) $inf['descuento'];

                $newTotalBoleta = $totalBruto;
                if (!empty($inf['pagado_inicio'])) {
                    $newTotalBoleta -= (float) $inf['monto_pagado_inicio'];
                    if ($newTotalBoleta < 0) {
                        $newTotalBoleta = 0;
                    }
                }

                $boleta = Db::one('SELECT id, metodo_pago FROM boletas WHERE ingreso_id = ? AND anulada = 0', [$id]);

                if ($boleta) {
                    $metodo = $boleta['metodo_pago'];

                    Db::run('UPDATE boletas SET total = ?, subtotal = ? WHERE id = ?',
                        [$newTotalBoleta, $newTotalBoleta / self::DIVISOR_IGV, $boleta['id']]);

                    Db::run('UPDATE boletas SET monto_efectivo=0, monto_yape=0, monto_plin=0, monto_transferencia=0, monto_tarjeta=0 WHERE id=?',
                        [$boleta['id']]);

                    // Mismo match, misma consecuencia de [D-12].
                    $columna = $metodo === 'YAPE' ? 'monto_yape' : 'monto_efectivo';
                    Db::run("UPDATE boletas SET $columna = ? WHERE id = ?", [$newTotalBoleta, $boleta['id']]);

                    Db::run('UPDATE ingresos SET monto_efectivo=0, monto_yape=0 WHERE id=?', [$id]);
                    if ($metodo === 'YAPE') {
                        Db::run('UPDATE ingresos SET monto_yape = ? WHERE id=?', [$newTotalBoleta, $id]);
                    } elseif ($metodo === 'EFECTIVO' || $metodo === 'MIXTO') {
                        Db::run('UPDATE ingresos SET monto_efectivo = ? WHERE id=?', [$newTotalBoleta, $id]);
                    }
                }

                $this->markSolicitudAsCompleted($id);

                return $newTotalBoleta;
            });

            return Legacy::success([
                'message'     => 'Items y total actualizados correctamente',
                'nuevo_total' => $nuevoTotal,
            ]);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make(Db::mensajeDriver($e), 500);
        }
    }

    /**
     * DIVERGENCIA DELIBERADA: editar una boleta de una caja ya cerrada exige
     * rol de ADMINISTRADOR.
     *
     * El motivo salió de los datos: hay **50 boletas anuladas después** de que
     * su sesión de caja se cerrara. Cada una de esas anulaciones cambiaba
     * retroactivamente lo que aquel turno «debería» haber tenido, y la pantalla
     * de detalle mostraba el número recalculado en vez del firmado. Congelar el
     * arqueo (ver `SesionCajaController::cerrar`) resuelve la mitad; esto
     * resuelve la otra, limitando quién puede reescribir un turno cerrado.
     *
     * Durante su turno el cajero sigue corrigiendo sin trabas: la restricción
     * solo aplica cuando la caja de esa boleta ya está CERRADA.
     *
     * No se hace con el middleware `RequiereRol` porque la condición no depende
     * de la ruta sino del estado de la fila, y hasta no leer la boleta no se
     * sabe si aplica.
     */
    private function exigirAdminSiLaCajaEstaCerrada(mixed $ingresoId): void
    {
        $separados = Db::one('SELECT pagos_separados, monto_pagado_inicio, tarifas_normalizadas FROM ingresos WHERE id = ?', [$ingresoId]);
        if (!empty($separados['tarifas_normalizadas'])) throw ApiException::make('Esta cuenta utiliza tarifas históricas. La corrección de comprobantes requiere conciliación de pagos.',409);
        if (!empty($separados['pagos_separados']) && (float) $separados['monto_pagado_inicio'] > 0) {
            throw ApiException::make('Esta cuenta tiene pagos registrados. La corrección y devolución de estos pagos aún no está disponible.', 409);
        }
        $cerrada = Db::col("
            SELECT COUNT(*)
            FROM boletas b
            JOIN sesiones_caja s ON s.id = b.sesion_caja_id
            WHERE b.ingreso_id = ? AND s.estado = 'CERRADA'
        ", [$ingresoId]);

        if ((int) $cerrada === 0) {
            return;
        }

        $usuarioId = auth('api')->id();

        if (!$usuarioId) {
            throw ApiException::make('No autenticado', 401);
        }

        if (!Rol::tiene($usuarioId, 'ADMINISTRADOR')) {
            throw ApiException::make(
                'La caja de esta boleta ya fue cerrada: solo un administrador puede modificarla', 403);
        }
    }

    /**
     * Cierra la solicitud de ajuste asociada al ingreso, si la hubiera.
     *
     * ── DIVERGENCIA DELIBERADA [D-14] ───────────────────────────────────────
     *
     * El legacy tenía DOS fallos encadenados en esta línea:
     *
     * 1. **Escribía en `solicitudes_ajuste`** (singular), una tabla vestigial que
     *    está siempre vacía. Era la única línea del sistema que la mencionaba, así
     *    que el UPDATE no tocaba nunca ninguna fila y las solicitudes se quedaban
     *    PENDIENTE para siempre. La tabla real lleva `s` final.
     *
     * 2. Y la transición era **PENDIENTE → APROBADA**. Arreglar solo el nombre de
     *    la tabla habría sido peor que el fallo: editar la boleta habría aprobado
     *    una solicitud que ningún administrador aprobó, o sea, el cajero se daría
     *    permiso a sí mismo con solo hacer el cambio. El circuito de aprobación
     *    dejaría de servir para nada.
     *
     * Ahora la transición es **APROBADA → COMPLETADA**, que respeta el flujo
     * previsto —el cajero pide, el administrador aprueba, la edición completa— y
     * estrena el estado `COMPLETADA` del enum, que existía y no usaba nadie. Si la
     * solicitud no está aprobada, editar la boleta no la toca.
     */
    private function markSolicitudAsCompleted(mixed $id): void
    {
        Db::run("UPDATE solicitudes_ajustes SET estado = 'COMPLETADA', resuelto_at = NOW() WHERE ingreso_id = ? AND estado = 'APROBADA'",
            [$id]);
    }
}
