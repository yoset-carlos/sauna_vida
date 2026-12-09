<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Traducción de una categoría de tarifa al nombre de su columna en `ingresos`,
 * y el DDL en caliente que mantiene esas columnas al día.
 *
 * Esto es el landmine D-2 en estado puro. El sistema no tiene una tabla de
 * relación tarifa→columna: la deduce con `strpos` sobre el texto que el usuario
 * escribió en el formulario de tarifas. Consecuencias reales, medidas contra la
 * base viva:
 *
 *   «Adolecentes» (sin la S) NO contiene 'ADOLESC', así que cae al else y crea
 *   `cantidad_adolecentes`, con la errata dentro del nombre de columna.
 *
 *   «Señores» pierde la ñ: `preg_replace('/[^a-z0-9_]+/', '_', 'señores')`
 *   sustituye los dos bytes de la ñ por un único `_` → `cantidad_se_ores`.
 *
 * Y como `syncIngresosColumns()` tiene una lista fija de nombres «correctos»
 * (`cantidad_adolescentes`, `cantidad_senores`) que crea siempre, la tabla
 * `ingresos` acaba con AMBAS versiones: las que escribe `store()` y las que
 * nadie usa. La expresión GENERATED de `total_personas` suma las ocho.
 *
 * Renombrar una tarifa en la interfaz cambia la columna destino y los datos
 * anteriores dejan de contarse, en silencio. No se arregla aquí: hacerlo
 * cambiaría cifras históricas. Es una decisión de negocio pendiente.
 */
final class TarifaColumnas
{
    /**
     * La lista de nombres «correctos» que el legacy crea siempre, existan o no
     * tarifas que los usen. El orden importa: determina en qué orden se añaden
     * las columnas y, por tanto, el orden de los sumandos de `total_personas`.
     */
    private const COLUMNAS_BASE = [
        'cantidad_ninos',
        'cantidad_adolescentes',
        'cantidad_adultos',
        'cantidad_adultos_mayores',
        'cantidad_academia',
        'cantidad_senores',
    ];

    /**
     * Cadena de `strpos` del legacy, sin tocar una coma.
     *
     * Las dos condiciones negativas —`MAYOR` en la rama de adulto y `NIVEL` en
     * la de niño— son las que impiden que «ADULTO MAYOR» caiga en adultos y que
     * una categoría con «NIVEL» caiga en niños.
     */
    public static function paraCategoria(string $categoria): string
    {
        $cat = strtoupper(trim($categoria));

        if (strpos($cat, 'ADULTO') !== false && strpos($cat, 'MAYOR') === false) {
            return 'cantidad_adultos';
        }
        if (strpos($cat, 'NI') !== false && strpos($cat, 'NIVEL') === false) {
            return 'cantidad_ninos';
        }
        if (strpos($cat, 'ADOLESC') !== false) {
            return 'cantidad_adolescentes';
        }
        if (strpos($cat, 'MAYOR') !== false) {
            return 'cantidad_adultos_mayores';
        }
        if (strpos($cat, 'ACADEMIA') !== false) {
            return 'cantidad_academia';
        }

        $safeName = strtolower(trim($cat));
        $safeName = preg_replace('/[^a-z0-9_]+/', '_', $safeName);

        return 'cantidad_' . $safeName;
    }

    /**
     * Crea las columnas que falten en `ingresos` y, si creó alguna, reescribe la
     * expresión GENERATED de `total_personas`.
     *
     * NUNCA dentro de una transacción: en MySQL el DDL provoca un commit
     * implícito, así que un `ALTER TABLE` a mitad de una transacción confirma en
     * silencio todo lo escrito hasta ese punto. El legacy lo llama siempre fuera
     * y aquí se mantiene igual.
     *
     * Tampoco borra columnas: eliminar una tarifa deja su columna en la tabla y
     * dentro de la suma. Por eso `deleteTarifa()` no cambia la estructura.
     *
     * El orden de los sumandos sale de `SHOW COLUMNS`, es decir, del orden
     * ordinal de la tabla. Es lo que hace que la expresión sea reproducible
     * byte a byte entre el legacy y Laravel, y lo que verifica el harness con la
     * clave `esquema` del manifiesto.
     */
    public static function sincronizar(): void
    {
        $categorias = array_column(Db::all('SELECT categoria FROM tarifas'), 'categoria');

        $esperadas = self::COLUMNAS_BASE;
        foreach ($categorias as $cat) {
            $col = self::paraCategoria((string) $cat);
            if (!in_array($col, $esperadas)) {
                $esperadas[] = $col;
            }
        }

        $existentes = array_map(
            static fn (array $fila): string => strtolower((string) $fila['Field']),
            Db::all('SHOW COLUMNS FROM ingresos')
        );

        $huboAltas = false;
        foreach ($esperadas as $col) {
            if (!in_array($col, $existentes)) {
                // El nombre viene de `paraCategoria()`, que solo deja pasar
                // [a-z0-9_], así que interpolarlo es seguro. No hay forma de
                // parametrizar un identificador en DDL.
                Db::ddl("ALTER TABLE ingresos ADD COLUMN `$col` INT DEFAULT 0");
                $existentes[] = $col;
                $huboAltas = true;
            }
        }

        if (!$huboAltas) {
            return;
        }

        $sumandos = [];
        foreach ($existentes as $col) {
            if (strpos($col, 'cantidad_') === 0) {
                $sumandos[] = "`$col`";
            }
        }

        if (count($sumandos) > 0) {
            $expr = implode(' + ', $sumandos);
            Db::ddl("ALTER TABLE ingresos MODIFY COLUMN total_personas INT GENERATED ALWAYS AS ($expr) STORED");
        }
    }

    /**
     * TODAS las columnas `cantidad_*` que existen hoy en `ingresos`.
     *
     * Son ocho donde deberían ser cinco: a las seis de `COLUMNAS_BASE` se suman
     * `cantidad_adolecentes` y `cantidad_se_ores`, nacidas de la errata y de la
     * ñ (ver la cabecera de esta clase).
     *
     * Quien escriba cantidades tiene que recorrer ESTA lista y no una fija, o se
     * dejará columnas sin tocar que `total_personas` sigue sumando. Es
     * exactamente el fallo que tenía `updateAjusteItems`.
     *
     * Se lee de la tabla y no se cachea: crear una tarifa añade columnas en
     * caliente, así que la lista cambia durante la vida del proceso.
     *
     * @return list<string>
     */
    public static function columnasDeCantidad(): array
    {
        $columnas = [];
        foreach (Db::all('SHOW COLUMNS FROM ingresos') as $fila) {
            $col = strtolower((string) $fila['Field']);
            if (str_starts_with($col, 'cantidad_')) {
                $columnas[] = $col;
            }
        }

        return $columnas;
    }

    /**
     * Mapa columna → precio de las tarifas activas.
     *
     * El legacy repite la cadena de `strpos` en CUATRO sitios. Tres usan el
     * texto ya pasado por `strtoupper`; el cuarto (`store()`) usa el original en
     * la rama del else. Son equivalentes byte a byte porque `strtoupper` y
     * `strtolower` en PHP solo tocan `a-z`/`A-Z`: aplicarlos en cadena sobre
     * bytes ≥ 128 —la ñ de «Señores»— no los altera. Comprobado con la tarifa
     * real: los dos caminos dan `cantidad_se_ores`.
     *
     * @return array<string, float>
     */
    public static function mapaDePrecios(): array
    {
        $mapa = [];
        foreach (Db::all('SELECT m.columna, t.precio FROM tarifas t JOIN tarifa_claves_legacy m ON m.tarifa_id=t.id WHERE t.activo=1') as $t) {
            $mapa[$t['columna']] = (float) $t['precio'];
        }

        return $mapa;
    }
}
