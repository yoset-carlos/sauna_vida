/**
 * Encabezado de una banda del panel.
 *
 * El panel se lee en dos bandas con nombre — lo que pide acción y lo que solo se
 * consulta — en vez del antiguo "Monitor en Tiempo Real", que ponía las cinco
 * tarjetas al mismo peso visual y no decía qué mirar primero.
 */

interface Props {
    titulo: string;
    nota: string;
    /** Cuántos elementos hay en curso. Si es 0 o no se pasa, no se muestra nada. */
    contador?: number;
}

const TituloBanda = ({ titulo, nota, contador }: Props) => (
    <div className="flex items-center gap-3 px-1 shrink-0">
        <h3 className="text-[10px] font-black text-emerald-800 uppercase tracking-[0.3em]">{titulo}</h3>
        <span className="text-[9px] font-black text-emerald-600/70 uppercase tracking-[0.2em]">· {nota}</span>
        {!!contador && (
            <span className="ml-auto text-[9px] font-black text-emerald-700 uppercase tracking-[0.2em]">
                {contador} en curso
            </span>
        )}
    </div>
);

export default TituloBanda;
