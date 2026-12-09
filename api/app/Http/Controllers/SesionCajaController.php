<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\Actor;
use App\Support\Anticipos;
use App\Support\Db;
use App\Support\Legacy;
use App\Support\Rol;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

/**
 * Sesiones de caja: apertura, cierre y arqueo.
 *
 * Port del legacy, con **la mayor divergencia deliberada del proyecto**.
 *
 * ── [D-6, resuelto] Había cuatro cifras de efectivo esperado ────────────────
 *
 * El legacy calculaba el esperado de tres formas distintas en el backend —dos de
 * ellas en la MISMA respuesta— y el frontend añadía una cuarta. Los datos
 * dijeron a dónde llevaba eso: de las 50 sesiones cerradas en seis meses,
 * **ninguna cuadraba con el efectivo físico y 28 coincidían al céntimo con la
 * fórmula del sistema, Yape incluido**. El importe «contado» no se contaba: se
 * copiaba de la pantalla, que lo mostraba justo encima de la casilla.
 *
 * Hoy hay UNA sola definición, en `calcularEfectivoEsperado()`:
 *
 *     inicial + Σmonto_efectivo + manuales − egresos
 *
 * El Yape queda fuera porque es dinero que llega a un teléfono, no al cajón.
 *
 * ── Lo que sostiene que el arqueo sirva para algo ───────────────────────────
 *
 *   `contar()`              el recuento se ancla a una versión del libro de caja
 *   `reabrirConteo()`       válvula de escape, solo ADMINISTRADOR
 *   `cerrar()`              congela el desglose para que nadie reescriba el pasado
 *   `getDetalleSesion()`    distingue cifras firmadas de recalculadas
 *
 * ── La caja pertenece a quien la abre ─────────────────────────────────
 *
 * Hasta la fase 0 del rediseño el usuario estaba cableado a 1: ni `abrir()`, ni
 * `cerrar()`, ni `getSesionActual()` miraban el token. Las 50 sesiones cerradas
 * del histórico dicen todas «usuario 1» aunque las abriera y contara gente
 * distinta, así que el registro no servía para preguntar quién hizo qué.
 *
 * Ahora la identidad sale del token y de ningún otro sitio
 * (`Actor::autenticado()`): sin token, 401. El `usuario_id` del cuerpo deja de
 * admitirse —era editable por quien llamara— y con él se va la última forma de
 * firmar un arqueo con el nombre de otro.
 *
 * ── Una sola caja, no una por persona ─────────────────────────────────
 *
 * Atribuir la sesión a su dueño NO la convierte en un turno. El negocio tiene
 * una caja física y no tiene turnos (ficha 09), así que `sesionAbierta()` busca
 * LA sesión abierta, sea de quien sea, y `abrir()` rechaza si ya hay una.
 *
 * La diferencia con el comportamiento anterior es sutil pero importante: antes
 * `abrir()` solo miraba las sesiones del usuario 1, de modo que una sesión
 * abierta por otro no impedía abrir una segunda. En los datos reales nunca pasó
 * —todas son del 1—, pero en cuanto la atribución es real dejaría de ser
 * teórico.
 */
final class SesionCajaController extends Controller
{
    /**
     * LA sesión de caja abierta, sea de quien sea.
     *
     * Una sola caja física y sin turnos: si hay una abierta, es «la caja de
     * hoy» para todo el mundo. Antes cada consulta preguntaba por las sesiones
     * del usuario 1 y `getSesionActual()` añadía además un respaldo que cogía
     * cualquiera; esto unifica las seis búsquedas en una sola definición.
     *
     * @param string $columnas Qué traer. Varios sitios solo necesitan el `id`.
     */
    private function sesionAbierta(string $columnas = '*'): ?array
    {
        return Db::one("SELECT $columnas FROM sesiones_caja WHERE estado = 'ABIERTA' ORDER BY id DESC LIMIT 1");
    }

    /** POST /caja/abrir */
    public function abrir(Request $request): JsonResponse
    {
        $usuarioId = Actor::autenticado();

        $data = json_decode($request->getContent(), true);

        if (!isset($data['monto_inicial']) || $data['monto_inicial'] < 0) {
            throw ApiException::make('Monto inicial inválido', 400);
        }

        // Hay una caja física y no hay turnos: cualquier sesión abierta bloquea.
        if ($this->sesionAbierta('id')) {
            throw ApiException::make('Ya hay una sesión de caja abierta', 400);
        }

        try {
            // DESVIACIÓN DELIBERADA: no se porta el `error_log()` de depuración.
            $id = Db::insert("
                INSERT INTO sesiones_caja (usuario_id, monto_inicial, notas_apertura, estado, fecha_apertura)
                VALUES (?, ?, ?, 'ABIERTA', NOW())
            ", [$usuarioId, $data['monto_inicial'], $data['notas_apertura'] ?? null]);

            // Segundo argumento cadena → mensaje y estado 200, no 201.
            return Legacy::success(['id' => $id], 'Caja abierta correctamente');
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al abrir caja: ' . Db::mensajeDriver($e));
        }
    }

    /**
     * POST /caja/cerrar
     *
     * Sin transacción, igual que el legacy: son varias lecturas y un único
     * UPDATE.
     *
     * ── DIVERGENCIA DELIBERADA: el Yape ya no cuenta como efectivo ───────────
     *
     * El legacy calcula el esperado como
     * `inicial + Σefectivo + Σyape + manuales − egresos`. Sumar el Yape —dinero
     * que llega a un teléfono— hacía imposible comparar contra billetes
     * contados, y el análisis de las 50 sesiones cerradas lo confirmó: **ninguna
     * cuadraba con el efectivo físico y 28 cuadraban al céntimo con la fórmula,
     * Yape incluido**. Es decir, el importe «contado» se copiaba de la pantalla.
     *
     * Ahora el esperado son solo billetes:
     *
     *     inicial + Σmonto_efectivo + manuales − egresos
     *
     * `monto_efectivo` ya viene neto de vuelto (comprobado: 1.599 de 1.604
     * boletas cumplen `total = efectivo + digital`), así que sirve directamente.
     * El comentario del legacy que decía lo contrario estaba equivocado.
     *
     * ── El arqueo queda CONGELADO ───────────────────────────────────────────
     *
     * Tres columnas que existían desde siempre y que ningún código escribía
     * —estaban a 0.00 en las 50 sesiones— guardan primero la foto del libro al
     * contar y quedan congeladas al cerrar. Así el esperado queda derivable sin
     * recalcular nada:
     *
     *     esperado = monto_inicial + total_ingresos_efectivo − total_egresos
     *
     * Importa porque hay 50 boletas anuladas DESPUÉS de cerrar su sesión: sin
     * congelar, recalcular hoy da un número distinto del que se firmó.
     * `total_ingresos_yape` se guarda solo como dato informativo; no entra en el
     * esperado.
     */
    public function cerrar(Request $request): JsonResponse
    {
        Actor::autenticado();

        $data = json_decode($request->getContent(), true);

        $sesion = $this->sesionAbierta();

        if (!$sesion) {
            throw ApiException::make('No hay una sesión de caja abierta', 400);
        }

        /*
         * Si hay un recuento vigente, MANDA ESE y se ignora lo que venga en el
         * cuerpo. Es lo que impide revisar la cifra después de ver el esperado
         * (ver `contar()`). Un conteo obsoleto se rechaza unas líneas abajo. Sin
         * recuento previo se usa el cuerpo, que mantiene el contrato de siempre
         * para quien llame a la API directamente.
         */
        $habiaConteo = $sesion['monto_final'] !== null;
        $montoFinal = $habiaConteo
            ? (float) $sesion['monto_final']
            : ($data['monto_final'] ?? null);

        if ($montoFinal === null || $montoFinal < 0) {
            throw ApiException::make('Monto final inválido', 400);
        }

        [$montoEsperado, $ingresosEfectivo, $egresosManuales, $ventas] = $this->calcularEfectivoEsperado($sesion);

        /*
         * El importe contado solo es válido para el libro de caja que existía
         * al registrarlo. Si otra terminal cobró, anuló o registró un movimiento
         * después, cerrar con el número viejo fabricaría un faltante/sobrante.
         * `contar()` guarda ese desglose junto al recuento y lo renueva cuando
         * detecta un cambio; aquí se impide cerrar durante esa ventana.
         */
        if ($habiaConteo && !$this->conteoCorrespondeAlLibro($sesion, $ingresosEfectivo, $egresosManuales, $ventas)) {
            throw ApiException::make(
                'La caja cambió después del conteo. Vuelva a contar el efectivo antes de cerrar.',
                409
            );
        }

        $diferencia = $montoFinal - $montoEsperado;
        $data['monto_final'] = $montoFinal;

        try {
            Db::run("
                UPDATE sesiones_caja
                SET monto_final = ?,
                    diferencia = ?,
                    total_ingresos_efectivo = ?,
                    total_ingresos_yape = ?,
                    total_egresos = ?,
                    estado = 'CERRADA',
                    fecha_cierre = CURRENT_TIMESTAMP,
                    notas_cierre = ?
                WHERE id = ?
            ", [
                $data['monto_final'],
                $diferencia,
                $ingresosEfectivo,
                (float) $ventas['yape'],
                $egresosManuales,
                $data['notas_cierre'] ?? null,
                $sesion['id'],
            ]);

            return Legacy::success(null, 'Caja cerrada correctamente');
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al cerrar caja: ' . Db::mensajeDriver($e));
        }
    }

    /**
     * Efectivo que debería haber en el cajón, y sus componentes.
     *
     * Un solo sitio para la fórmula, porque la usan `contar()`, `cerrar()` y —vía
     * el resumen— la pantalla. Que las tres coincidan es justamente lo que no
     * pasaba antes.
     *
     * @return array{0: float, 1: float, 2: float, 3: array}
     */
    private function calcularEfectivoEsperado(array $sesion): array
    {
        $ventas = Db::one('
            SELECT
                COALESCE(SUM(monto_efectivo), 0) as efectivo,
                COALESCE(SUM(monto_yape), 0)     as yape
            FROM boletas
            WHERE sesion_caja_id = ? AND (anulada = 0 OR anulada IS NULL)
        ', [$sesion['id']]);
        $anticipos = Anticipos::porSesion((int) $sesion['id']);
        $ventas['efectivo'] = (float) $ventas['efectivo'] + $anticipos['efectivo'];
        $ventas['yape'] = (float) $ventas['yape'] + $anticipos['yape'];

        $ingresosManuales = (float) Db::col("
            SELECT COALESCE(SUM(monto), 0) as total
            FROM caja_movimientos
            WHERE sesion_caja_id = ? AND tipo = 'INGRESO'
        ", [$sesion['id']]);

        $egresosManuales = (float) Db::col("
            SELECT COALESCE(SUM(monto), 0) as total
            FROM caja_movimientos
            WHERE sesion_caja_id = ? AND tipo = 'EGRESO'
        ", [$sesion['id']]);

        // Todo el efectivo que entró al cajón: ventas cobradas en billetes más
        // los aportes manuales. El Yape queda fuera a propósito.
        $ingresosEfectivo = (float) $ventas['efectivo'] + $ingresosManuales;
        $esperado = (float) $sesion['monto_inicial'] + $ingresosEfectivo - $egresosManuales;

        return [$esperado, $ingresosEfectivo, $egresosManuales, $ventas];
    }

    /** El recuento y el libro siguen describiendo exactamente la misma caja. */
    private function conteoCorrespondeAlLibro(
        array $sesion,
        float $ingresosEfectivo,
        float $egresos,
        array $ventas
    ): bool {
        return abs((float) $sesion['total_ingresos_efectivo'] - $ingresosEfectivo) < 0.005
            && abs((float) $sesion['total_ingresos_yape'] - (float) $ventas['yape']) < 0.005
            && abs((float) $sesion['total_egresos'] - $egresos) < 0.005;
    }

    /**
     * POST /caja/contar — registra el recuento del cajón para el libro actual.
     *
     * ── Por qué existe este endpoint ────────────────────────────────────────
     *
     * El cierre a ciegas del frontend enseña el esperado solo DESPUÉS de teclear
     * lo contado. Pero sin ayuda del servidor quedaba un hueco: cancelar en ese
     * segundo paso, ya sabiendo la cifra, y volver a empezar con otra.
     *
     * Aquí se cierra. El primer recuento se graba en `sesiones_caja.monto_final`
     * junto con una foto del libro en las tres columnas `total_*`. Mientras el
     * libro no cambie, llamar otra vez devuelve el mismo número sin cambiarlo.
     * Si después entra una venta o movimiento, esa foto deja de coincidir y el
     * siguiente recuento reemplaza al obsoleto. `cerrar()` solo acepta un conteo
     * cuya foto siga vigente.
     *
     * Si hubo un error genuino de conteo, un administrador lo libera con
     * `POST /caja/reabrir-conteo`.
     *
     * No existe en el legacy: es un endpoint nuevo y por tanto una divergencia
     * deliberada. Llamarlo en el sistema viejo da 404.
     */
    public function contar(Request $request): JsonResponse
    {
        Actor::autenticado();

        $data = json_decode($request->getContent(), true);

        $sesion = $this->sesionAbierta();

        if (!$sesion) {
            throw ApiException::make('No hay una sesión de caja abierta', 400);
        }

        $habiaConteo = $sesion['monto_final'] !== null;
        [$esperado, $ingresosEfectivo, $egresos, $ventas] = $this->calcularEfectivoEsperado($sesion);
        $conteoVigente = $habiaConteo
            && $this->conteoCorrespondeAlLibro($sesion, $ingresosEfectivo, $egresos, $ventas);

        if (!$conteoVigente) {
            if (!isset($data['monto_contado']) || !is_numeric($data['monto_contado']) || $data['monto_contado'] < 0) {
                throw ApiException::make('Monto contado inválido', 400);
            }

            $valoresNuevos = [
                (float) $data['monto_contado'],
                $ingresosEfectivo,
                (float) $ventas['yape'],
                $egresos,
            ];

            if ($habiaConteo) {
                // Compare-and-swap: si dos pestañas recontaran a la vez, solo
                // puede sustituir la foto obsoleta la primera que llegue.
                $actualizadas = Db::run('
                    UPDATE sesiones_caja
                    SET monto_final = ?, total_ingresos_efectivo = ?, total_ingresos_yape = ?, total_egresos = ?
                    WHERE id = ? AND monto_final = ?
                      AND total_ingresos_efectivo = ? AND total_ingresos_yape = ? AND total_egresos = ?
                ', [
                    ...$valoresNuevos,
                    $sesion['id'],
                    $sesion['monto_final'],
                    $sesion['total_ingresos_efectivo'],
                    $sesion['total_ingresos_yape'],
                    $sesion['total_egresos'],
                ]);
            } else {
                $actualizadas = Db::run('
                    UPDATE sesiones_caja
                    SET monto_final = ?, total_ingresos_efectivo = ?, total_ingresos_yape = ?, total_egresos = ?
                    WHERE id = ? AND monto_final IS NULL
                ', [...$valoresNuevos, $sesion['id']]);
            }

            // Se relee en vez de fiarse: devuelve el conteo que ganó incluso si
            // otra pestaña actualizó primero.
            $sesion = Db::one('SELECT * FROM sesiones_caja WHERE id = ?', [$sesion['id']]);
            $yaRegistrado = $actualizadas === 0;
        } else {
            $yaRegistrado = true;
        }

        $contado = (float) $sesion['monto_final'];
        [$esperado, $ingresosEfectivo, $egresos, $ventas] = $this->calcularEfectivoEsperado($sesion);

        return Legacy::success([
            'monto_contado'  => $contado,
            'monto_esperado' => $esperado,
            'diferencia'     => $contado - $esperado,
            // true si el recuento ya estaba grabado de antes: el frontend lo usa
            // para avisar de que esa cifra no se puede rehacer.
            'ya_registrado'  => $yaRegistrado,
            'detalle' => [
                'monto_inicial'     => (float) $sesion['monto_inicial'],
                'ventas_efectivo'   => (float) $ventas['efectivo'],
                'ventas_yape'       => (float) $ventas['yape'],
                'ingresos_efectivo' => $ingresosEfectivo,
                'egresos'           => $egresos,
            ],
        ]);
    }

    /**
     * POST /caja/reabrir-conteo — libera el recuento. Solo ADMINISTRADOR.
     *
     * La válvula de escape de `contar()`. Sin ella, un cajero que teclea 1.500 en
     * vez de 150 se queda atrapado con un descuadre falso que además queda
     * registrado. Con ella, el error se corrige pero deja de ser algo que uno se
     * hace a sí mismo en silencio: hay que pedírselo a un administrador.
     */
    public function reabrirConteo(): JsonResponse
    {
        $usuarioId = Actor::autenticado();

        if (!Rol::tiene($usuarioId, 'ADMINISTRADOR')) {
            throw ApiException::make('Solo un administrador puede reabrir el conteo', 403);
        }

        $sesion = $this->sesionAbierta('id');

        if (!$sesion) {
            throw ApiException::make('No hay una sesión de caja abierta', 400);
        }

        Db::run('UPDATE sesiones_caja SET monto_final = NULL WHERE id = ?', [$sesion['id']]);

        return Legacy::success(null, 'Conteo reabierto: se puede volver a contar');
    }

    /**
     * GET /caja/sesion-actual
     *
     * Devuelve la fila completa de la sesión más un bloque `resumen`. Si no hay
     * ninguna abierta responde 200 con `data: null`, no un 404.
     */
    public function getSesionActual(): JsonResponse
    {
        Actor::autenticado();

        $sesion = $this->sesionAbierta();

        if (!$sesion) {
            return Legacy::success(null);
        }

        /*
         * DIVERGENCIA DELIBERADA: una sola definición de efectivo esperado.
         *
         * El legacy devolvía DOS cifras incompatibles en esta misma respuesta
         * (`neto_efectivo` y `monto_esperado`) y el cierre calculaba una tercera.
         * Ahora las tres son la misma y coinciden con lo que `cerrar()` guardará:
         *
         *     inicial + Σmonto_efectivo + manuales − egresos
         *
         * Se usa `SUM(monto_efectivo)` directamente y no `Σtotal − digital` como
         * hacía el legacy: son equivalentes en 1.599 de 1.604 boletas, pero la
         * primera es el efectivo realmente registrado y no depende de que el
         * total cuadre con el desglose de pagos.
         */
        $importeCobrado = Anticipos::importeCobradoSql();
        $ingresosData = Db::one("
            SELECT
                COALESCE(SUM($importeCobrado), 0) as total,
                COALESCE(SUM(monto_efectivo), 0) as solo_efectivo,
                COALESCE(SUM(monto_yape), 0)     as solo_yape
            FROM boletas
            WHERE sesion_caja_id = ? AND (anulada = 0 OR anulada IS NULL)
        ", [$sesion['id']]);

        $ingresosVentasTotal = (float) $ingresosData['total'];
        $anticipos = Anticipos::porSesion((int) $sesion['id']);
        $ingresosVentasEfectivo = (float) $ingresosData['solo_efectivo'] + $anticipos['efectivo'];
        $ingresosVentasYape = (float) $ingresosData['solo_yape'] + $anticipos['yape'];
        $ingresosVentasTotal += $anticipos['efectivo'] + $anticipos['yape'];

        // Los movimientos manuales se cuentan siempre como efectivo físico.
        // Sin COALESCE: sin filas el SUM es NULL y el cast a float lo deja en 0.
        $movs = Db::one("
            SELECT
                SUM(CASE WHEN tipo = 'INGRESO' THEN monto ELSE 0 END) as ingresos_manuales,
                SUM(CASE WHEN tipo = 'EGRESO' THEN monto ELSE 0 END) as egresos_manuales
            FROM caja_movimientos
            WHERE sesion_caja_id = ?
        ", [$sesion['id']]);

        $ingresosTotal = $ingresosVentasTotal + (float) $movs['ingresos_manuales'];
        $egresosTotal = (float) $movs['egresos_manuales'];

        $netoEfectivo = (float) $sesion['monto_inicial']
            + $ingresosVentasEfectivo
            + (float) $movs['ingresos_manuales']
            - $egresosTotal;

        // `resumen` se AÑADE a la fila, así que va al final del objeto JSON.
        $sesion['resumen'] = [
            // `ingresos` sigue siendo lo FACTURADO en el turno (efectivo + digital
            // + aportes manuales). Es la tarjeta «INGRESOS», no el arqueo.
            'ingresos'      => $ingresosTotal,
            'egresos'       => $egresosTotal,
            'neto_efectivo' => $netoEfectivo,
            // Misma cifra que `neto_efectivo` y que la que usará el cierre. Se
            // conserva la clave porque el frontend la lee.
            'monto_esperado' => $netoEfectivo,
            'detalle' => [
                'ventas_total'      => $ingresosVentasTotal,
                'ventas_efectivo'   => $ingresosVentasEfectivo,
                'ventas_yape'       => $ingresosVentasYape,
                'ingresos_manuales' => (float) $movs['ingresos_manuales'],
                'egresos_manuales'  => (float) $movs['egresos_manuales'],
            ],
        ];

        return Legacy::success($sesion);
    }

    /**
     * GET /caja/sesiones
     *
     * `username_apertura` y `username_cierre` salen del MISMO join, así que
     * siempre valen lo mismo: quien cerró la caja no se registra en ningún sitio.
     */
    public function getHistorial(): JsonResponse
    {
        Actor::autenticado();

        return Legacy::success(Db::all("
            SELECT
                s.id,
                s.usuario_id,
                s.monto_inicial,
                s.monto_final,
                s.diferencia,
                s.estado,
                s.notas_apertura,
                s.notas_cierre,
                u.username as username_apertura,
                u.username as username_cierre,
                (SELECT COUNT(*) FROM boletas b WHERE b.sesion_caja_id = s.id AND (b.anulada = 0 OR b.anulada IS NULL)) as total_ventas_count,
                (SELECT COUNT(*) FROM caja_movimientos m WHERE m.sesion_caja_id = s.id AND m.tipo = 'EGRESO') as total_egresos_count,
                CASE
                    WHEN s.fecha_apertura IS NULL OR s.fecha_apertura = '0000-00-00 00:00:00'
                    THEN NULL
                    ELSE DATE_FORMAT(s.fecha_apertura, '%Y-%m-%d %H:%i:%s')
                END as fecha_apertura,
                CASE
                    WHEN s.fecha_cierre IS NULL OR s.fecha_cierre = '0000-00-00 00:00:00'
                    THEN NULL
                    ELSE DATE_FORMAT(s.fecha_cierre, '%Y-%m-%d %H:%i:%s')
                END as fecha_cierre
            FROM sesiones_caja s
            LEFT JOIN usuarios u ON s.usuario_id = u.id
            ORDER BY s.id DESC
            LIMIT 50
        "));
    }

    /** GET /caja/sesion-detalle?id=N */
    public function getDetalleSesion(Request $request): JsonResponse
    {
        Actor::autenticado();

        $sesionId = $request->query('id');
        if (!$sesionId) {
            // 400, no 422.
            throw ApiException::make('ID de sesión requerido', 400);
        }

        try {
            $sesion = Db::one('
                SELECT s.*, u.username as username_apertura
                FROM sesiones_caja s
                LEFT JOIN usuarios u ON s.usuario_id = u.id
                WHERE s.id = ?
            ', [$sesionId]);

            if (!$sesion) {
                throw ApiException::make('Sesión no encontrada', 404);
            }

            $importeCobrado = Anticipos::importeCobradoSql();
            $ventas = Db::one("
                SELECT
                    COALESCE(SUM(monto_efectivo), 0) as total_efectivo,
                    COALESCE(SUM(monto_yape), 0) as total_yape,
                    COALESCE(SUM(monto_plin), 0) as total_plin,
                    COALESCE(SUM(monto_transferencia), 0) as total_transferencia,
                    COALESCE(SUM(monto_tarjeta), 0) as total_tarjeta,
                    COALESCE(SUM($importeCobrado), 0) as total_ventas,
                    COUNT(*) as cantidad_ventas
                FROM boletas
                WHERE sesion_caja_id = ? AND (anulada = 0 OR anulada IS NULL)
            ", [$sesionId]);
            $anticipos = Anticipos::porSesion((int) $sesionId);
            $ventas['total_efectivo'] = (float) $ventas['total_efectivo'] + $anticipos['efectivo'];
            $ventas['total_yape'] = (float) $ventas['total_yape'] + $anticipos['yape'];
            $ventas['total_ventas'] = (float) $ventas['total_ventas'] + $anticipos['efectivo'] + $anticipos['yape'];

            $movs = Db::one("
                SELECT
                    COALESCE(SUM(CASE WHEN tipo = 'INGRESO' THEN monto ELSE 0 END), 0) as ingresos_manuales,
                    COALESCE(SUM(CASE WHEN tipo = 'EGRESO' THEN monto ELSE 0 END), 0) as egresos_manuales
                FROM caja_movimientos
                WHERE sesion_caja_id = ?
            ", [$sesionId]);

            // Boletas y movimientos manuales en una sola lista ordenada por hora.
            $detalle = Db::all("
                SELECT
                    b.id,
                    'VENTA' as tipo_movimiento,
                    CONCAT(b.serie, '-', LPAD(b.numero, 8, '0')) as codigo,
                    b.created_at as fecha_hora,
                    CASE WHEN i.pagos_separados = 1 THEN b.monto_efectivo + b.monto_yape ELSE b.total END as monto,
                    b.monto_efectivo,
                    b.monto_yape,
                    COALESCE(b.cliente_nombre, 'Cliente General') as descripcion,
                    'INGRESO' as tipo_flujo
                FROM boletas b
                LEFT JOIN ingresos i ON i.id = b.ingreso_id
                WHERE b.sesion_caja_id = ? AND (b.anulada = 0 OR b.anulada IS NULL)

                UNION ALL

                SELECT
                    cm.id,
                    cm.tipo as tipo_movimiento,
                    CONCAT('MOV-', LPAD(cm.id, 6, '0')) as codigo,
                    cm.created_at as fecha_hora,
                    cm.monto,
                    CASE WHEN cm.tipo = 'INGRESO' THEN cm.monto ELSE 0 END as monto_efectivo,
                    0 as monto_yape,
                    cm.concepto as descripcion,
                    cm.tipo as tipo_flujo

                FROM caja_movimientos cm
                WHERE cm.sesion_caja_id = ?

                UNION ALL

                SELECT a.id, 'INGRESO' as tipo_movimiento,
                    CONCAT('ANT-', LPAD(a.id, 6, '0')) as codigo,
                    a.created_at as fecha_hora, a.efectivo + a.yape as monto,
                    a.efectivo as monto_efectivo, a.yape as monto_yape,
                    CONCAT('Pago anticipado - cuenta ', i.codigo) as descripcion,
                    'INGRESO' as tipo_flujo
                FROM ingreso_anticipos a
                JOIN ingresos i ON i.id = a.ingreso_id
                WHERE a.sesion_caja_id = ? AND a.anulado = 0

                ORDER BY fecha_hora ASC
            ", [$sesionId, $sesionId, $sesionId]);

            $montoInicial = (float) $sesion['monto_inicial'];
            $totalIngresosManuales = (float) $movs['ingresos_manuales'];

            /*
             * ── DIVERGENCIA DELIBERADA: el arqueo cerrado no se recalcula ────
             *
             * Antes se recomputaba siempre sobre las boletas ACTUALES. Con 50
             * boletas anuladas después de cerrar su sesión, eso hacía que 22
             * arqueos mostraran hoy un descuadre que no existía al firmarlos.
             *
             * Ahora, si la sesión se cerró con el código nuevo, se leen las
             * cifras congeladas. `arqueo_congelado` le dice al frontend cuál de
             * los dos casos está viendo.
             *
             * Las 50 sesiones históricas tienen las columnas a 0.00 —nunca se
             * rellenaron—, así que se detectan por ahí y se siguen recalculando.
             * No se pueden reconstruir: nadie guardó qué boletas tenía cada una
             * en el momento del cierre.
             */
            $congelado = $sesion['estado'] === 'CERRADA'
                && ((float) $sesion['total_ingresos_efectivo'] > 0 || (float) $sesion['total_egresos'] > 0);

            if ($congelado) {
                $totalIngresosEfectivo = (float) $sesion['total_ingresos_efectivo'];
                $totalEgresos = (float) $sesion['total_egresos'];
                $saldoTeorico = $montoInicial + $totalIngresosEfectivo - $totalEgresos;
                $diferencia = (float) $sesion['diferencia'];
            } else {
                // Sesión abierta, o cerrada antes de este cambio: se calcula al
                // vuelo con la fórmula nueva, solo billetes.
                $totalIngresosEfectivo = (float) $ventas['total_efectivo'] + $totalIngresosManuales;
                $totalEgresos = (float) $movs['egresos_manuales'];
                $saldoTeorico = $montoInicial + $totalIngresosEfectivo - $totalEgresos;
                $diferencia = $sesion['estado'] === 'CERRADA'
                    ? ((float) $sesion['monto_final'] - $saldoTeorico)
                    : (float) $sesion['diferencia'];
            }

            $totalIngresos = $totalIngresosEfectivo;

            $fechaApertura = ($sesion['fecha_apertura'] && $sesion['fecha_apertura'] !== '0000-00-00 00:00:00')
                ? $sesion['fecha_apertura'] : null;
            $fechaCierre = ($sesion['fecha_cierre'] && $sesion['fecha_cierre'] !== '0000-00-00 00:00:00')
                ? $sesion['fecha_cierre'] : null;

            return Legacy::success([
                'sesion' => [
                    'id'                => $sesion['id'],
                    'estado'            => $sesion['estado'],
                    'fecha_apertura'    => $fechaApertura,
                    'fecha_cierre'      => $fechaCierre,
                    'username_apertura' => $sesion['username_apertura'] ?? 'ADMIN',
                    'nombre_apertura'   => $sesion['username_apertura'] ?? 'ADMIN',
                    'notas_apertura'    => $sesion['notas_apertura'] ?? null,
                    'notas_cierre'      => $sesion['notas_cierre'] ?? null,
                ],
                'resumen' => [
                    'monto_inicial'        => $montoInicial,
                    'ventas_efectivo'      => (float) $ventas['total_efectivo'],
                    'ventas_yape'          => (float) $ventas['total_yape'],
                    'ventas_plin'          => (float) $ventas['total_plin'],
                    'ventas_transferencia' => (float) $ventas['total_transferencia'],
                    'ventas_tarjeta'       => (float) $ventas['total_tarjeta'],
                    'total_ventas_bruto'   => (float) $ventas['total_ventas'],
                    'cantidad_ventas'      => (int) $ventas['cantidad_ventas'],
                    'ingresos_manuales'    => $totalIngresosManuales,
                    'total_ingresos'       => $totalIngresos,
                    'total_egresos'        => $totalEgresos,
                    'saldo_teorico'        => $saldoTeorico,
                    'saldo_fisico'         => (float) $sesion['monto_final'],
                    'diferencia'           => $diferencia,
                    // false = las cifras se recalcularon sobre las boletas de
                    // HOY, así que pueden no coincidir con lo que se firmó. Es
                    // el caso de las 50 sesiones cerradas antes de este cambio.
                    'arqueo_congelado'     => $congelado,
                ],
                'movimientos' => $detalle,
            ]);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al obtener detalle: ' . Db::mensajeDriver($e), 500);
        }
    }
}
