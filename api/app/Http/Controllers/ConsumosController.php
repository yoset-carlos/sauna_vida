<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\Actor;
use App\Support\Db;
use App\Support\Rol;
use App\Support\Legacy;
use App\Support\TimerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

/**
 * Consumos de una cuenta: ventas, alquileres y servicios con temporizador.
 *
 * El movimiento de existencias depende del indicador `controla_stock` del
 * producto: se valida y descuenta al registrar un consumo, y se repone al
 * deshacerlo únicamente mientras el producto tenga el control activado.
 */
final class ConsumosController extends Controller
{
    /** POST /consumos */
    public function store(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if ((empty($input['ingreso_id']) && empty($input['reserva_id']))
            || empty($input['producto_id'])
            || empty($input['cantidad'])
        ) {
            throw ApiException::make('Datos incompletos para el consumo (requiere ingreso_id o reserva_id)', 422);
        }

        if (filter_var($input['cantidad'], FILTER_VALIDATE_INT) === false || (int)$input['cantidad'] < 1 || (int)$input['cantidad'] > 10000) throw ApiException::make('Cantidad inválida',422);

        try {
            $consumoId = \Illuminate\Support\Facades\DB::transaction(function () use ($input) {
                if (!empty($input['ingreso_id'])) {
                    $cuenta=Db::one('SELECT estado FROM ingresos WHERE id=? FOR UPDATE',[$input['ingreso_id']]);
                    if (!$cuenta || !in_array($cuenta['estado'],['ACTIVO','PENDIENTE_PAGO'],true)) throw ApiException::make('La cuenta no admite consumos nuevos',409);
                }
                // 1. Obtener datos del producto
                $producto = Db::one('SELECT * FROM productos WHERE id = ? FOR UPDATE', [$input['producto_id']]);

                if (!$producto) {
                    throw ApiException::make('Producto no encontrado', 404);
                }

                // 2. Determinar precio según tipo
                $precioUnitario = ($producto['tipo'] === 'ALQUILER')
                    ? $producto['precio_alquiler']
                    : $producto['precio_venta'];

                // 3. Validar Stock (regla 1 de D-4). `in_array` sin modo estricto,
                // igual que el legacy: con `categoria_id` NULL ninguna coincide y
                // la validación acaba aplicándose.
                if ((bool) $producto['controla_stock'] && $producto['stock'] < $input['cantidad']) {
                    throw ApiException::make(
                        "Stock insuficiente para '{$producto['nombre']}'. Disponibles: {$producto['stock']}",
                        422
                    );
                }

                /*
                 * Aquí muere toda la rama de reservas.
                 *
                 * La validación de arriba acepta `reserva_id` como alternativa a
                 * `ingreso_id`, pero este INSERT no incluye `reserva_id` y pasa
                 * `ingreso_id` a NULL... sobre una columna declarada NOT NULL.
                 * Resultado: error 1048, rollback y 500. **Registrar un consumo
                 * contra una reserva es imposible**, sea del tipo que sea, y por
                 * eso `GET /consumos/reserva` siempre devuelve una lista vacía.
                 * Verificado contra el esquema y contra el legacy en ejecución.
                 *
                 * `total` es GENERATED STORED: incluirla daría error 3105.
                 */
                $consumoId = Db::insert('
                    INSERT INTO consumos (
                        ingreso_id, producto_id, tipo, cantidad, precio_unitario, estado_alquiler
                    ) VALUES (?, ?, ?, ?, ?, ?)
                ', [
                    $input['ingreso_id'] ?? null,
                    $input['producto_id'],
                    $producto['tipo'],
                    $input['cantidad'],
                    $precioUnitario,
                    ($producto['tipo'] === 'ALQUILER') ? 'EN_USO' : null,
                ]);

                /*
                 * 4. Descontar stock (regla 2 de D-4). Fíjate en que la condición
                 * NO es la misma que la de validación: aquí solo se exime la
                 * categoría 4, mientras que la validación eximía además 3, 13 y 1.
                 *
                 * DESVIACIÓN DELIBERADA: no se portan los tres `error_log()` de
                 * depuración («STOCK UPDATE - Producto ID…») ni el SELECT de
                 * verificación que solo servía para alimentarlos. Escribían en el
                 * log de Apache en cada consumo registrado. Misma decisión que con
                 * los volcados a fichero de A4 y A5.
                 */
                if ((bool) $producto['controla_stock']) {
                    Db::run('
                        UPDATE productos
                        SET stock = stock - ?
                        WHERE id = ?
                    ', [$input['cantidad'], $input['producto_id']]);
                }

                // 5. Si es servicio con tiempo, crear registro en servicios_activos.
                // Nace PENDIENTE y sin horas: el reloj no arranca hasta
                // `iniciar-servicio`.
                if ($producto['tipo'] === 'SERVICIO') {
                    $recursoId = $input['recurso_id'] ?? null;
                    $duracion = $input['duracion_minutos'] ?? $producto['duracion_minutos'] ?? 60;

                    Db::insert("
                        INSERT INTO servicios_activos (
                            consumo_id, recurso_id, ingreso_id, hora_inicio, hora_fin_estimada, duracion_original, estado
                        ) VALUES (?, ?, ?, NULL, NULL, ?, 'PENDIENTE')
                    ", [
                        $consumoId,
                        $recursoId,
                        $input['ingreso_id'] ?? null,
                        $duracion,
                    ]);

                    /*
                     * CÓDIGO INALCANZABLE, portado por fidelidad.
                     *
                     * Solo entraría sin `ingreso_id`, y en ese caso el INSERT de
                     * arriba ya habría abortado la transacción. Si algún día se
                     * arreglara aquello, esto fallaría a su vez: `servicios_activos`
                     * tampoco tiene columna `reserva_id`.
                     */
                    if (empty($input['ingreso_id']) && !empty($input['reserva_id'])) {
                        Db::run(
                            'UPDATE servicios_activos SET reserva_id = ? WHERE consumo_id = ?',
                            [$input['reserva_id'], $consumoId]
                        );
                    }
                }

                // 6. Actualizar totales del ingreso (solo si hay ingreso_id)
                if (!empty($input['ingreso_id'])) {
                    $this->updateIngresoTotals((int) $input['ingreso_id']);
                }

                return $consumoId;
            }, 1);
        } catch (ApiException $e) {
            // En el legacy estos errores escapaban del try gracias al `exit` de
            // `Response::error()`, así que nunca se convertían en el 500 genérico.
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al registrar consumo', 500, Db::mensajeDriver($e));
        }

        return Legacy::success(['id' => (int) $consumoId], 201);
    }

    /** POST /consumos/iniciar-servicio */
    public function iniciarServicio(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['consumo_id'])) {
            throw ApiException::make('ID de consumo requerido', 422);
        }

        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($input): void {
                $servicio = Db::one('SELECT * FROM servicios_activos WHERE consumo_id = ?', [$input['consumo_id']]);

                if (!$servicio) {
                    throw ApiException::make('Servicio no encontrado', 404);
                }
                if ($servicio['estado'] !== 'PENDIENTE') {
                    throw ApiException::make('El servicio no está pendiente', 400);
                }

                // Las dos horas las pone MySQL con NOW(), no PHP. El reloj del
                // servidor de base de datos es el que manda para los timers.
                Db::run("
                    UPDATE servicios_activos
                    SET estado = 'EN_CURSO',
                        hora_inicio = NOW(),
                        hora_fin_estimada = DATE_ADD(NOW(), INTERVAL ? MINUTE)
                    WHERE consumo_id = ?
                ", [$servicio['duracion_original'], $input['consumo_id']]);
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al iniciar servicio', 500, Db::mensajeDriver($e));
        }

        return Legacy::success(['message' => 'Servicio iniciado correctamente']);
    }

    /** GET /consumos/reserva?reserva_id=N */
    public function listByReserva(Request $request): JsonResponse
    {
        $reservaId = $request->query('reserva_id');
        if (!$reservaId) {
            throw ApiException::make('ID de reserva requerido', 422);
        }

        // Siempre vacío en la práctica: `store()` nunca rellena `consumos.reserva_id`.
        return Legacy::success(Db::all('
            SELECT c.*, p.nombre as producto_nombre
            FROM consumos c
            JOIN productos p ON c.producto_id = p.id
            WHERE c.reserva_id = ?
        ', [$reservaId]));
    }

    /** GET /consumos?ingreso_id=N */
    public function listByIngreso(Request $request): JsonResponse
    {
        $ingresoId = $request->query('ingreso_id');
        if (!$ingresoId) {
            throw ApiException::make('ID de ingreso requerido', 422);
        }

        // Sin ORDER BY, igual que el legacy: el orden lo decide el motor.
        return Legacy::success(Db::all('
            SELECT c.*, p.nombre as producto_nombre
            FROM consumos c
            JOIN productos p ON c.producto_id = p.id
            WHERE c.ingreso_id = ?
        ', [$ingresoId]));
    }

    /** GET /consumos/timer?id=N */
    public function getTimer(Request $request): JsonResponse
    {
        $id = $request->query('id');
        if (!$id) {
            throw ApiException::make('ID de consumo requerido', 422);
        }

        $status = TimerService::getTimerStatus((int) $id);
        if (!$status) {
            throw ApiException::make('Timer no encontrado', 404);
        }

        return Legacy::success($status);
    }

    /** GET /ingresos/timers?ingreso_id=N */
    public function listTimersByIngreso(Request $request): JsonResponse
    {
        $ingresoId = $request->query('ingreso_id');
        if (!$ingresoId) {
            throw ApiException::make('ID de ingreso requerido', 422);
        }

        return Legacy::success(TimerService::getActiveTimersByIngreso((int) $ingresoId));
    }

    /** POST /consumos/extender */
    public function extender(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['consumo_id']) || empty($input['minutos'])) {
            throw ApiException::make('Datos incompletos', 422);
        }

        // `costo` se transporta hasta el servicio y allí se descarta (D-9).
        $success = TimerService::extenderTiempo(
            (int) $input['consumo_id'],
            (int) $input['minutos'],
            (float) ($input['costo'] ?? 0)
        );

        if (!$success) {
            throw ApiException::make('Error al extender tiempo', 500);
        }

        return Legacy::success(['message' => 'Tiempo extendido correctamente']);
    }

    /** GET /timers/activos */
    public function getAllActiveTimers(): JsonResponse
    {
        return Legacy::success(TimerService::getAllActiveTimers());
    }

    public function getOperationalTimers(): JsonResponse
    {
        return Legacy::success(TimerService::getOperationalTimers());
    }

    /** POST /consumos/devolver */
    public function devolver(Request $request): JsonResponse
    {
        $input = json_decode($request->getContent(), true);

        if (empty($input['consumo_id']) || empty($input['estado'])) {
            throw ApiException::make('ID de consumo y estado requeridos', 422);
        }

        $nuevoEstado = $input['estado'];
        if (!in_array($nuevoEstado, ['DEVUELTO', 'PERDIDO'])) {
            throw ApiException::make('Estado inválido. Use DEVUELTO o PERDIDO', 400);
        }

        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($input, $nuevoEstado): void {
                $consumo = Db::one('SELECT * FROM consumos WHERE id = ?', [$input['consumo_id']]);

                if (!$consumo) {
                    throw ApiException::make('Consumo no encontrado', 404);
                }
                if ($consumo['tipo'] !== 'ALQUILER') {
                    throw ApiException::make('Este item no es un alquiler', 400);
                }

                // Solo cambia el estado. Marcar PERDIDO no cobra penalidad ni
                // descuenta stock: el legacy lo dejó a medias y así se queda.
                Db::run('UPDATE consumos SET estado_alquiler = ? WHERE id = ?', [$nuevoEstado, $input['consumo_id']]);
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al procesar devolución', 500, Db::mensajeDriver($e));
        }

        return Legacy::success(['message' => 'Item actualizado a ' . $nuevoEstado]);
    }

    /**
     * Minutos que Cocina tiene para deshacer un consumo recién agregado.
     *
     * La ficha 06 dice que Cocina deshace «lo recién agregado dentro del flujo
     * actual» y que corregir lo antiguo es de Recepción. Ese «flujo actual» es
     * un concepto de la pantalla, y el servidor no lo ve: el panel de Cocina y
     * el botón de borrar del detalle llaman al MISMO endpoint.
     *
     * La misma ficha admite «una política equivalente verificable», y con lo
     * que hay en la tabla la única disponible es la antigüedad: `consumos` no
     * tiene columna `usuario_id` —comprobado contra el esquema vivo—, así que
     * no se puede preguntar quién lo creó.
     *
     * Diez minutos: un consumo metido por error se detecta en uno o dos, y
     * diez dan margen sin convertir esto en «Cocina borra la tarde entera».
     *
     * Lo que esta política NO consigue, dicho sin rodeos:
     *   · Cocina puede deshacer un consumo reciente que metiera Recepción.
     *   · Cocina no puede deshacer el suyo pasada la ventana; tendrá que
     *     pedírselo a Recepción.
     * Ambos se cierran el día que `consumos` tenga autor.
     */
    private const MINUTOS_PARA_DESHACER = 10;

    /**
     * POST /consumos/delete  ·  DELETE /consumos/{id}
     *
     * El id puede llegar por tres vías distintas y se toman en este orden:
     * cuerpo, query y segmento de la URL. El router legacy resolvía la tercera
     * inyectando `$_GET['id']` antes de llamar al controlador.
     */
    public function destroy(Request $request, ?string $id = null): JsonResponse
    {
        $input = json_decode($request->getContent(), true);
        $id = $input['id'] ?? $request->query('id') ?? $id;

        if (!$id) {
            throw ApiException::make('ID de consumo requerido', 422);
        }

        // Quién borra. El middleware de la ruta ya exigió token y uno de los
        // tres roles; aquí solo se distingue si puede corregir lo antiguo.
        $puedeCorregirAntiguos = Rol::tiene(Actor::autenticado(), 'ADMINISTRADOR', 'RECEPCIONISTA');

        try {
            \Illuminate\Support\Facades\DB::transaction(function () use ($id, $puedeCorregirAntiguos): void {
                $consumo = Db::one('SELECT * FROM consumos WHERE id = ?', [$id]);

                if (!$consumo) {
                    throw ApiException::make('Consumo no encontrado', 404);
                }

                if (!$puedeCorregirAntiguos && !$this->recienAgregado($consumo)) {
                    throw ApiException::make(
                        'Solo se puede deshacer un consumo dentro de los '
                        . self::MINUTOS_PARA_DESHACER
                        . ' minutos siguientes. Pídeselo a recepción.',
                        403
                    );
                }

                $ingresoId = $consumo['ingreso_id'];

                // 1. Si es servicio, eliminar de servicios_activos
                if ($consumo['tipo'] === 'SERVICIO') {
                    Db::run('DELETE FROM servicios_activos WHERE consumo_id = ?', [$id]);
                }

                /*
                 * 2. Reponer stock (regla 3 de D-4).
                 *
                 * `consumos` no tiene columna `categoria_id`, así que esto es
                 * siempre `null != 4` → siempre cierto. Tampoco mira `ubicacion`.
                 * Resultado: repone stock de productos a los que nunca se les
                 * descontó. El `?? null` evita el aviso de PHP sin cambiar el
                 * valor —desviación de avisos ya aprobada—; el comportamiento
                 * defectuoso se mantiene intacto.
                 */
                $producto = Db::one('SELECT controla_stock FROM productos WHERE id = ?', [$consumo['producto_id']]);
                if ($producto && (bool) $producto['controla_stock']) {
                    Db::run('
                        UPDATE productos
                        SET stock = stock + ?
                        WHERE id = ?
                    ', [$consumo['cantidad'], $consumo['producto_id']]);
                }

                // 3. Eliminar de consumos
                Db::run('DELETE FROM consumos WHERE id = ?', [$id]);

                // 4. Actualizar totales del ingreso. El tipo `int` es el del
                // legacy: un consumo sin `ingreso_id` (creado contra una reserva)
                // provoca aquí un TypeError, que no es una Exception y por tanto
                // escapaba incluso del catch original.
                $this->updateIngresoTotals((int) $ingresoId);
            }, 1);
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw ApiException::make('Error al eliminar consumo', 500, Db::mensajeDriver($e));
        }

        return Legacy::success(['message' => 'Consumo eliminado correctamente']);
    }

    /**
     * ¿El consumo entra en la ventana de deshacer?
     *
     * Se compara contra el reloj de MySQL con `TIMESTAMPDIFF` en vez de restar
     * en PHP: `created_at` lo escribe MySQL con su propio `CURRENT_TIMESTAMP`, y
     * este sistema ya arrastra un cálculo que mezcla los dos relojes. Restar
     * aquí con el de PHP volvería a abrir esa puerta.
     */
    private function recienAgregado(array $consumo): bool
    {
        if (empty($consumo['created_at'])) {
            // Sin fecha no se puede afirmar que sea reciente, así que no lo es.
            return false;
        }

        $minutos = Db::col(
            'SELECT TIMESTAMPDIFF(MINUTE, ?, NOW())',
            [$consumo['created_at']]
        );

        return $minutos !== null && (int) $minutos < self::MINUTOS_PARA_DESHACER;
    }

    /**
     * Recalcula los subtotales de la cuenta a partir de sus consumos.
     *
     * Suma `cantidad * precio_unitario` en vez de la columna `total`, que sí
     * existe y es GENERATED —el comentario del legacy dice lo contrario—. Da el
     * mismo número, así que no hay nada observable que corregir.
     *
     * Público porque el legacy lo declara así y otros controladores lo llaman.
     */
    public function updateIngresoTotals(int $ingresoId): void
    {
        $res = Db::all('
            SELECT tipo, SUM(cantidad * precio_unitario) as subtotal
            FROM consumos
            WHERE ingreso_id = ?
            GROUP BY tipo
        ', [$ingresoId]);

        $subConsumos = 0;
        $subServicios = 0;

        foreach ($res as $row) {
            if ($row['tipo'] === 'VENTA' || $row['tipo'] === 'ALQUILER') {
                $subConsumos += (float) $row['subtotal'];
            } else {
                $subServicios += (float) $row['subtotal'];
            }
        }

        /*
         * Esta consulta no sirve para nada: el original la usaba para calcular un
         * `$nuevoTotal` que nunca llegó a escribirse, porque `ingresos.total` es
         * una columna GENERATED. La suma se omite —no tiene efecto observable—
         * pero el SELECT se conserva, para no alterar la secuencia de sentencias
         * que la transacción ejecuta.
         */
        Db::col('SELECT subtotal_acceso FROM ingresos WHERE id = ?', [$ingresoId]);

        Db::run('
            UPDATE ingresos
            SET subtotal_consumos = ?, subtotal_servicios = ?
            WHERE id = ?
        ', [$subConsumos, $subServicios, $ingresoId]);
    }
}
