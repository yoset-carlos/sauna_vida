import { useRef } from 'react';
import { Eraser } from 'lucide-react';
import { Boton, Tarjeta, cx } from '../../../ui';
import { BILLETES, MONEDAS, DENOMINACIONES, type Denominacion } from '../../../utils/denominaciones';

/** Cantidades tal como se teclean: céntimos -> cadena. Vacío significa cero. */
export type Conteo = Record<number, string>;

interface Props {
    conteo: Conteo;
    onCambio: (centimos: number, valor: string) => void;
    onLimpiar: () => void;
    deshabilitado?: boolean;
}

/**
 * Conteo físico del cajón al cerrar turno.
 *
 * Sustituye al campo donde el cajero tecleaba el total a ojo. La diferencia no es
 * cosmética: un total suelto no se puede auditar, y cuando el arqueo salía descuadrado
 * no había forma de saber si faltaba un billete de 100 o si se contaron mal las
 * monedas. Aquí queda el detalle, y el total deja de poder escribirse a mano.
 *
 * Billetes y monedas van separados porque es como se cuenta un cajón, y en dos
 * columnas cada uno para que las once denominaciones ocupen seis filas y no once:
 * el modal de cierre tiene que caber en una pantalla de portátil.
 */
const ConteoDenominaciones = ({ conteo, onCambio, onLimpiar, deshabilitado = false }: Props) => {
    // Para saltar de campo con Enter sin enviar el formulario.
    const refsCampos = useRef<Record<number, HTMLInputElement | null>>({});

    const subtotalDe = (grupo: Denominacion[]) =>
        grupo.reduce((suma, d) => suma + (d.centimos * (Number(conteo[d.centimos]) || 0)) / 100, 0);

    const hayAlgoTecleado = DENOMINACIONES.some(d => (conteo[d.centimos] ?? '') !== '');

    /**
     * Enter salta a la siguiente denominación en vez de enviar.
     *
     * Los campos viven dentro de `<form id="cierre-caja-form">` y el botón de cerrar
     * está fuera con `form=`, así que un Enter dispararía el cierre del turno. Con once
     * campos numéricos delante, eso sería cuestión de tiempo.
     */
    const alPulsarTecla = (e: React.KeyboardEvent<HTMLInputElement>, indice: number) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();

        const siguiente = DENOMINACIONES[indice + 1];
        if (siguiente) refsCampos.current[siguiente.centimos]?.focus();
        else e.currentTarget.blur();
    };

    const celda = (d: Denominacion) => {
        const indice = DENOMINACIONES.findIndex(x => x.centimos === d.centimos);
        const cantidad = Number(conteo[d.centimos]) || 0;
        const subtotal = (d.centimos * cantidad) / 100;

        return (
            <div
                key={d.centimos}
                className="h-11 flex items-center gap-2 rounded-xl border border-emerald-100 bg-white px-2"
            >
                <span className="w-12 shrink-0 text-right text-xs font-black text-emerald-950 tabular-nums">
                    {d.etiqueta}
                </span>
                <input
                    // Texto y no `number` a propósito: el spinner roba ancho y la rueda
                    // del ratón cambiaría el valor al hacer scroll dentro del modal.
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    disabled={deshabilitado}
                    ref={el => { refsCampos.current[d.centimos] = el; }}
                    autoFocus={indice === 0}
                    aria-label={`Cantidad de ${d.tipo === 'billete' ? 'billetes' : 'monedas'} de ${d.etiqueta} soles`}
                    className="w-12 h-9 shrink-0 rounded-lg border border-emerald-100 bg-emerald-50 text-center text-sm
                               font-black text-emerald-950 tabular-nums placeholder:text-emerald-300
                               focus:outline-none focus:ring-4 focus:ring-emerald-600/20 focus:border-emerald-300
                               disabled:opacity-50 transition-all"
                    placeholder="0"
                    value={conteo[d.centimos] ?? ''}
                    // Sanear aquí deja los negativos y los decimales fuera por
                    // construcción, no por validación.
                    onChange={e => onCambio(d.centimos, e.target.value.replace(/\D/g, ''))}
                    // Al recontar, teclear reemplaza: corregir un 2 por un 3 no deja un 23.
                    onFocus={e => e.target.select()}
                    onKeyDown={e => alPulsarTecla(e, indice)}
                />
                <span
                    className={cx(
                        'flex-1 text-right text-[11px] font-bold tabular-nums',
                        cantidad > 0 ? 'text-emerald-600' : 'text-transparent',
                    )}
                >
                    {subtotal.toFixed(2)}
                </span>
            </div>
        );
    };

    const seccion = (titulo: string, grupo: Denominacion[]) => (
        <Tarjeta
            tono="crear"
            titulo={titulo}
            accion={
                <span className="text-sm font-black text-emerald-950 tabular-nums">
                    S/ {subtotalDe(grupo).toFixed(2)}
                </span>
            }
        >
            <div className="grid grid-cols-2 gap-2">{grupo.map(celda)}</div>
        </Tarjeta>
    );

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
                    Conteo del efectivo en caja
                </label>
                <Boton
                    tono="neutro"
                    variante="fantasma"
                    tamano="sm"
                    icono={<Eraser size={14} />}
                    onClick={onLimpiar}
                    disabled={deshabilitado || !hayAlgoTecleado}
                >
                    Limpiar
                </Boton>
            </div>

            {seccion('Billetes', BILLETES)}
            {seccion('Monedas', MONEDAS)}
        </div>
    );
};

export default ConteoDenominaciones;
