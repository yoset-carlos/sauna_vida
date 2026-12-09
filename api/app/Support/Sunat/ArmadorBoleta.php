<?php

declare(strict_types=1);

namespace App\Support\Sunat;

use App\Support\Db;
use App\Support\TarifaColumnas;

/**
 * Traduce una boleta del sauna al payload que espera la API de facturación.
 *
 * Aquí viven las decisiones que no son obvias. Las cuatro que importan:
 *
 * **1. El detalle se reconstruye, no se copia.** `boletas` guarda importes, no
 * líneas: el desglose vive repartido entre `ingresos.cantidad_*` (el acceso),
 * `consumos` (lo que tomó dentro), `ingresos.penalidad` y el JSON
 * `boletas.detalle_perdidas`. Se rehace igual que lo hace la pantalla de
 * impresión.
 *
 * **2. Es un DUPLICADO deliberado de `BoletasController::getBoletaDetail()`.**
 * Podrían compartir código, y a primera vista deberían. No lo hacen porque ese
 * método está congelado por el harness A/B —sus golden comparan el JSON campo a
 * campo— y porque necesitan cosas distintas: el ticket quiere una cadena
 * legible («Gaseosa (Servicio)»), SUNAT quiere código, unidad de catálogo 65 y
 * cantidad. Unificarlos obligaría a que el ticket cambiara de forma.
 *
 * **3. Las líneas tienen que sumar EXACTAMENTE `boletas.total`.** No siempre lo
 * hacen: el descuento y el adelanto de la entrada bajan el total sin quitar
 * ninguna línea. Medido sobre las 1.612 boletas no anuladas de la base, 1.592
 * cuadran solas y 20 no. Para esas 20 se añade un descuento global de catálogo
 * 53 tipo `03` («no afecta la base imponible»), que es el que corresponde con
 * régimen NRUS, donde todo va a inafectas.
 *
 * **4. El emisor es NRUS, así que NO se manda `tip_afe_igv`.** La API pone
 * `30` (inafecto) y `tipo_operacion 0113` por su cuenta, según el régimen del
 * emisor. Mandarlo desde aquí sería fijar en el sauna una decisión tributaria
 * que puede cambiar sin que nadie toque este código.
 */
final class ArmadorBoleta
{
    /** SUNAT exige documento de identidad por encima de este importe. */
    private const LIMITE_SIN_DOCUMENTO = 700.00;

    /** Catálogo 53: descuento global que no afecta la base imponible. */
    private const DESCUENTO_GLOBAL_SIN_BASE = '03';

    /**
     * @throws NoEmitible cuando la boleta no puede convertirse en un comprobante válido
     */
    public function armar(array $boleta): array
    {
        $ingreso = Db::one('SELECT * FROM ingresos WHERE id = ?', [$boleta['ingreso_id']]);

        if (!$ingreso) {
            throw new NoEmitible('La boleta ' . $boleta['id'] . ' apunta a un ingreso que no existe.');
        }

        $total = round((float) $boleta['total'], 2);

        if ($total <= 0) {
            throw new NoEmitible('No se emite un comprobante por importe cero.');
        }

        $cliente = $this->cliente($boleta, $total);
        $items = $this->items($boleta, $ingreso);

        if ($items === []) {
            throw new NoEmitible('La boleta no tiene ninguna línea que declarar.');
        }

        $payload = [
            'serie' => (string) config('facturacion.serie', 'B001'),
            /*
             * La fecha del cobro, no la de hoy. Si una boleta se queda atascada
             * y el barrido la reintenta mañana, el comprobante tiene que seguir
             * diciendo cuándo se vendió. El precio de esa honestidad es que una
             * boleta muy vieja puede ser rechazada por extemporánea; entonces
             * hace falta decidirlo a mano, que es lo correcto.
             */
            'fecha_emision' => date('Y-m-d', strtotime((string) $boleta['created_at'])),
            'tipo_moneda'   => 'PEN',
            'forma_pago'    => 'Contado',
            'cliente'       => $cliente,
            'items'         => $items,
        ];

        /*
         * Los pagos NO se mandan. Son opcionales, y el reparto entre efectivo y
         * Yape es lo que sostiene el arqueo de caja de ESTE sistema: duplicarlo
         * en la API crearía una segunda versión de la verdad sin nadie que las
         * concilie. Aquí solo se declara el comprobante.
         */

        return $this->cuadrar($payload, $total);
    }

    /**
     * Ajusta el payload para que el total declarado sea exactamente el cobrado.
     *
     * La API recalcula los totales a partir de las líneas, así que no basta con
     * mandar `mto_imp_venta`: hay que darle una razón por la que el importe es
     * menor (descuento global) o mayor (un cargo más).
     */
    private function cuadrar(array $payload, float $total): array
    {
        $suma = 0.0;
        foreach ($payload['items'] as $item) {
            $suma += round($item['cantidad'] * $item['precio_unitario'], 2);
        }
        $suma = round($suma, 2);

        $diferencia = round($suma - $total, 2);

        if (abs($diferencia) < 0.005) {
            return $payload;
        }

        if ($diferencia > 0) {
            // Sobra: descuento y/o adelanto de la entrada.
            $payload['descuentos_globales'] = [[
                'cod_tipo'   => self::DESCUENTO_GLOBAL_SIN_BASE,
                'monto'      => $diferencia,
                'monto_base' => $suma,
            ]];

            return $payload;
        }

        /*
         * Falta. No debería pasar —el checkout no tiene ningún concepto que suba
         * el total sin línea— pero si un redondeo lo provoca, es preferible una
         * línea explícita a un comprobante por menos de lo que se cobró.
         */
        $payload['items'][] = [
            'codigo'          => 'OTROS',
            'descripcion'     => 'OTROS CARGOS',
            'unidad'          => 'ZZ',
            'cantidad'        => 1,
            'precio_unitario' => abs($diferencia),
        ];

        return $payload;
    }

    /**
     * Cliente del comprobante.
     *
     * `boletas.cliente_dni` es un `varchar(20)` sin validar: guarda DNIs de 8
     * dígitos, algún RUC, y en 472 de 1.665 boletas está vacío. Se clasifica por
     * longitud, y lo que no encaje va como consumidor final.
     */
    private function cliente(array $boleta, float $total): array
    {
        $documento = preg_replace('/[^0-9]/', '', (string) ($boleta['cliente_dni'] ?? '')) ?? '';
        $nombre = trim((string) ($boleta['cliente_nombre'] ?? ''));

        $tipoDoc = null;
        if (strlen($documento) === 8) {
            $tipoDoc = '1';                                    // DNI
        } elseif (strlen($documento) === 11 && in_array(substr($documento, 0, 2), ['10', '15', '17', '20'], true)) {
            $tipoDoc = '6';                                    // RUC
        }

        // Sin nombre no hay cliente identificable, por muy válido que sea el
        // número: `razon_social` es obligatorio y SUNAT lo contrasta.
        if ($tipoDoc === null || $nombre === '' || strcasecmp($nombre, 'Cliente General') === 0) {
            if ($total > self::LIMITE_SIN_DOCUMENTO) {
                throw new NoEmitible(
                    'Boleta de S/ ' . number_format($total, 2) . ': por encima de S/ 700 SUNAT exige '
                    . 'el documento del cliente. Registre el DNI en la cuenta y reintente la emisión.'
                );
            }

            return config('facturacion.cliente_generico');
        }

        $cliente = [
            'tipo_doc'     => $tipoDoc,
            'num_doc'      => $documento,
            'razon_social' => mb_substr($nombre, 0, 1500),
        ];

        $direccion = trim((string) ($boleta['cliente_direccion'] ?? ''));
        if ($direccion !== '') {
            $cliente['direccion'] = mb_substr($direccion, 0, 500);
        }

        return $cliente;
    }

    /**
     * Las líneas del comprobante, en el mismo orden en que las lee el ticket.
     *
     * @return list<array<string, mixed>>
     */
    private function items(array $boleta, array $ingreso): array
    {
        $items = [];

        /* ── Acceso: una línea por categoría de tarifa ──────────────────── */
        $tarifas = Db::all('SELECT categoria, precio FROM tarifas WHERE activo = 1');
        $accesos = [];

        if (!empty($ingreso['tarifas_normalizadas'])) {
            foreach (\App\Support\TarifasIngreso::lineas((int)$ingreso['id']) as $linea) {
                $accesos[]=['codigo'=>'ACC-'.$linea['tarifa_id'],'descripcion'=>$linea['descripcion'],'unidad'=>'ZZ','cantidad'=>(int)$linea['cantidad'],'precio_unitario'=>(float)$linea['precio_unitario']];
            }
        } elseif (array_key_exists('tarifas_normalizadas',$ingreso)) {
            // Los históricos sin precio unitario conservan su subtotal conocido.
            if (!empty($ingreso['pagos_separados'])) {
                foreach (Db::all('SELECT descripcion,cantidad,precio FROM ingreso_acceso_detalles WHERE ingreso_id=? ORDER BY id',[$ingreso['id']]) as $linea) {
                    $accesos[]=['codigo'=>'ACCESO','descripcion'=>$linea['descripcion'],'unidad'=>'ZZ','cantidad'=>(int)$linea['cantidad'],'precio_unitario'=>(float)$linea['precio']];
                }
            }
        } else foreach ($tarifas as $tarifa) {
            $columna = TarifaColumnas::paraCategoria($tarifa['categoria']);
            $cantidad = (int) ($ingreso[$columna] ?? 0);

            if ($cantidad > 0) {
                $accesos[] = [
                    'codigo'          => $this->codigo('ACC', (string) $tarifa['categoria']),
                    'descripcion'     => 'ACCESO ' . mb_strtoupper((string) $tarifa['categoria']),
                    'unidad'          => 'ZZ',
                    'cantidad'        => $cantidad,
                    'precio_unitario' => round((float) $tarifa['precio'], 2),
                ];
            }
        }

        /*
         * Sin categorías pero con importe de acceso: pasa cuando la tarifa que
         * se cobró se desactivó después. Una línea global antes que perder el
         * importe.
         */
        if ($accesos === [] && (float) $ingreso['subtotal_acceso'] > 0) {
            $accesos[] = [
                'codigo'          => 'ACCESO',
                'descripcion'     => 'ACCESO AL LOCAL',
                'unidad'          => 'ZZ',
                'cantidad'        => 1,
                'precio_unitario' => round((float) $ingreso['subtotal_acceso'], 2),
            ];
        }

        $items = array_merge($items, $accesos);

        /* ── Consumos: bebidas, alquileres y servicios ──────────────────── */
        $consumos = Db::all('
            SELECT co.tipo, co.cantidad, co.precio_unitario, p.id AS producto_id, p.nombre
            FROM consumos co
            JOIN productos p ON co.producto_id = p.id
            WHERE co.ingreso_id = ?
            ORDER BY co.id
        ', [$ingreso['id']]);

        foreach ($consumos as $consumo) {
            $items[] = [
                'codigo'      => $this->codigo('P', (string) $consumo['producto_id']),
                'descripcion' => mb_substr((string) $consumo['nombre'], 0, 500),
                // Catálogo 65: `ZZ` es «servicio», `NIU` es «unidad». Un masaje
                // no se mide en unidades y una gaseosa sí.
                'unidad'          => $consumo['tipo'] === 'SERVICIO' ? 'ZZ' : 'NIU',
                'cantidad'        => (float) $consumo['cantidad'],
                'precio_unitario' => round((float) $consumo['precio_unitario'], 2),
            ];
        }

        /* ── Penalidad: recargo manual del cajero ───────────────────────── */
        $penalidad = round((float) ($ingreso['penalidad'] ?? 0), 2);
        if ($penalidad > 0) {
            $items[] = [
                'codigo'          => 'PENALIDAD',
                'descripcion'     => 'RECARGO POR PENALIDAD',
                'unidad'          => 'ZZ',
                'cantidad'        => 1,
                'precio_unitario' => $penalidad,
            ];
        }

        /* ── Pérdidas: reposición de lo que no volvió ───────────────────── */
        return array_merge($items, $this->perdidas($boleta));
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function perdidas(array $boleta): array
    {
        $cargo = round((float) ($boleta['cargo_perdida'] ?? 0), 2);

        if ($cargo <= 0) {
            return [];
        }

        $detalle = json_decode((string) ($boleta['detalle_perdidas'] ?? ''), true);
        $lineas = [];
        $suma = 0.0;

        if (is_array($detalle)) {
            foreach ($detalle as $perdido) {
                $cantidad = (float) ($perdido['cantidad'] ?? 1);
                $precio = round((float) ($perdido['precio_unitario'] ?? 0), 2);

                if ($cantidad <= 0 || $precio <= 0) {
                    continue;
                }

                $lineas[] = [
                    'codigo'          => 'PERDIDA',
                    'descripcion'     => mb_substr('REPOSICION: ' . ($perdido['nombre'] ?? 'ARTICULO'), 0, 500),
                    'unidad'          => 'NIU',
                    'cantidad'        => $cantidad,
                    'precio_unitario' => $precio,
                ];
                $suma += round($cantidad * $precio, 2);
            }
        }

        /*
         * El JSON es informativo: nadie garantiza que sume `cargo_perdida`, que
         * es el importe que de verdad se cobró. Si no cuadra, manda el importe
         * y se pierde el desglose —antes eso que un comprobante que no cuadra—.
         */
        if ($lineas === [] || abs(round($suma, 2) - $cargo) >= 0.005) {
            return [[
                'codigo'          => 'PERDIDA',
                'descripcion'     => 'REPOSICION POR PERDIDA DE ARTICULOS',
                'unidad'          => 'NIU',
                'cantidad'        => 1,
                'precio_unitario' => $cargo,
            ]];
        }

        return $lineas;
    }

    /** `items[].codigo` está limitado a 30 caracteres y no admite rarezas. */
    private function codigo(string $prefijo, string $valor): string
    {
        $limpio = preg_replace('/[^A-Za-z0-9]+/', '-', $valor) ?? '';

        return mb_substr($prefijo . '-' . mb_strtoupper(trim($limpio, '-')), 0, 30);
    }
}
