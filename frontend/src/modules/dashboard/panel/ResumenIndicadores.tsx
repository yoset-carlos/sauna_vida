import { usePermissions } from '../../../hooks/usePermissions';
import { Users, TrendingUp, Wallet, Key } from 'lucide-react';
import TarjetaIndicador from './TarjetaIndicador';
import { hace, horaDe } from '../../../utils/tiempoRelativo';
import type { OrigenDato } from '../../../context/CajaContext';

/**
 * Las cuatro cifras de cabecera del panel: aforo, dinero que entró, saldo en caja
 * y llaves sin devolver. Es lo primero que se mira al llegar al turno.
 */

interface Props {
    visitasActivas: number;
    cuentasActivas: number;
    /** Sólo el conteo de duchas en curso; el detalle vive en PanelDuchas. */
    duchasActivas: number;
    ingresosHoy: number;
    ingresosAyer: number;
    balance: number;
    montoApertura: number;
    llavesPendientes: number;
    /** Procedencia del balance: decide si la cifra se muestra como confirmada. */
    origenBalance?: OrigenDato;
    /** Instante del último balance que respondió el servidor. */
    balanceActualizadoEn?: number | null;
    /** Efectivo cobrado sin conexión que el servidor todavía no conoce. */
    efectivoPendienteSync?: number;
}

/**
 * Comparativa contra ayer. Devuelve texto y color juntos porque el color sólo
 * tiene sentido con su texto: verde si subió, rose si bajó, gris si no hay con qué
 * comparar. Los tonos son los de fondo claro — la versión anterior seguía usando
 * los del tema oscuro y el "0% vs ayer" salía blanco sobre blanco.
 */
const compararConAyer = (hoy: number, ayer: number): { texto: string; tono?: string } => {
    if (ayer > 0) {
        const pct = ((hoy - ayer) / ayer) * 100;
        if (pct > 0) return { texto: `+${pct.toFixed(0)}% vs ayer`, tono: 'text-emerald-600' };
        if (pct < 0) return { texto: `${pct.toFixed(0)}% vs ayer`, tono: 'text-rose-600' };
        return { texto: 'Igual que ayer' };
    }
    if (hoy > 0) return { texto: '+100% vs ayer', tono: 'text-emerald-600' };
    return { texto: '0% vs ayer' };
};

const ResumenIndicadores = ({
    visitasActivas,
    cuentasActivas,
    duchasActivas,
    ingresosHoy,
    ingresosAyer,
    balance,
    montoApertura,
    llavesPendientes,
    origenBalance = 'fresco',
    balanceActualizadoEn = null,
    efectivoPendienteSync = 0,
}: Props) => {
    const { can } = usePermissions();
    const comparativa = compararConAyer(ingresosHoy, ingresosAyer);

    // Sin cifra fiable se pinta un guion: un "S/ 0" se lee como caja vacía y es mentira.
    const balanceDudoso = origenBalance !== 'fresco';
    const valorCaja = origenBalance === 'restringido' ? 'Sin permiso' : origenBalance === 'vacio' ? '—' : `S/ ${balance.toFixed(0)}`;
    const subtextoCaja = efectivoPendienteSync > 0
        ? `Incluye S/ ${efectivoPendienteSync.toFixed(2)} sin sincronizar`
        : `Apertura: S/ ${montoApertura}`;

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 shrink-0">
            <TarjetaIndicador
                etiqueta="Personas en sala"
                valor={visitasActivas}
                subtexto={`${cuentasActivas} cuentas · ${duchasActivas} en jacuzzi/ducha`}
                icono={<Users size={20} />}
                tono="stock"
            />
            <TarjetaIndicador
                etiqueta="Ingresos del día"
                valor={can('caja.ver_resumen') ? `S/ ${ingresosHoy.toFixed(0)}` : 'Sin permiso'}
                subtexto={can('caja.ver_resumen') ? (can('reportes.ver_historicos') ? comparativa.texto : 'Turno actual') : 'Consulta con el administrador'}
                tonoSubtexto={comparativa.tono}
                icono={<TrendingUp size={20} />}
                tono="crear"
            />
            <TarjetaIndicador
                etiqueta="Caja actual"
                valor={valorCaja}
                subtexto={can('caja.ver_balance') ? subtextoCaja : 'Consulta con el administrador'}
                icono={<Wallet size={20} />}
                tono="historial"
                desactualizado={can('caja.ver_balance') && balanceDudoso}
                avisoDesactualizado={`sin confirmar · ${hace(balanceActualizadoEn)}`}
                tituloAviso={balanceActualizadoEn ? `Último dato del servidor: ${horaDe(balanceActualizadoEn)}` : 'Todavía sin respuesta del servidor'}
            />
            <TarjetaIndicador
                etiqueta="Llaves pendientes"
                valor={llavesPendientes}
                subtexto="por devolver al control"
                icono={<Key size={20} />}
                // Sin pendientes es un dato más; con pendientes es una tarea.
                tono={llavesPendientes > 0 ? 'editar' : 'neutro'}
                destacado={llavesPendientes > 0}
            />
        </div>
    );
};

export default ResumenIndicadores;
