import { usePermissions } from '../../../hooks/usePermissions';
import { Users, TrendingUp, Wallet, Receipt, Key } from 'lucide-react';
import TarjetaIndicador from './TarjetaIndicador';
import { hace, horaDe } from '../../../utils/tiempoRelativo';
import type { OrigenDato } from '../../../context/CajaContext';

interface Props {
    visitasActivas: number;
    cuentasActivas: number;
    duchasActivas: number;
    personasHoy?: number;
    ingresosHoy: number;
    ingresosAyer: number;
    egresosHoy?: number;
    ticketPromedio?: number;
    operacionesHoy?: number;
    balance: number;
    montoApertura: number;
    llavesPendientes: number;
    origenBalance?: OrigenDato;
    balanceActualizadoEn?: number | null;
    efectivoPendienteSync?: number;
}

const compararConAyer = (hoy: number, ayer: number): { texto: string; tono?: string } => {
    if (ayer > 0) {
        const pct = ((hoy - ayer) / ayer) * 100;
        if (pct > 0) return { texto: `+${pct.toFixed(0)}% vs ayer`, tono: 'text-emerald-700' };
        if (pct < 0) return { texto: `${pct.toFixed(0)}% vs ayer`, tono: 'text-rose-600' };
        return { texto: 'Igual que ayer' };
    }
    if (hoy > 0) return { texto: '+100% vs ayer', tono: 'text-emerald-700' };
    return { texto: 'Sin comparación con ayer' };
};

const ResumenIndicadores = ({
    visitasActivas,
    cuentasActivas,
    duchasActivas,
    personasHoy = 0,
    ingresosHoy,
    ingresosAyer,
    egresosHoy = 0,
    ticketPromedio = 0,
    operacionesHoy = 0,
    balance,
    montoApertura,
    llavesPendientes,
    origenBalance = 'fresco',
    balanceActualizadoEn = null,
    efectivoPendienteSync = 0,
}: Props) => {
    const { can } = usePermissions();
    const num = (v: unknown) => Number(v) || 0;
    const ingHoy = num(ingresosHoy);
    const ingAyer = num(ingresosAyer);
    const egHoy = num(egresosHoy);
    const ticketProm = num(ticketPromedio);
    const bal = num(balance);
    const apertura = num(montoApertura);
    const pendSync = num(efectivoPendienteSync);

    const comparativa = compararConAyer(ingHoy, ingAyer);
    const puedeResumenCaja = can('caja.ver_resumen');
    const puedeBalance = can('caja.ver_balance');

    const balanceDudoso = origenBalance !== 'fresco';
    const valorCaja =
        origenBalance === 'restringido'
            ? 'Sin permiso'
            : origenBalance === 'vacio'
                ? '—'
                : `S/ ${bal.toFixed(2)}`;
    const subtextoCaja =
        pendSync > 0
            ? `Incluye S/ ${pendSync.toFixed(2)} sin sincronizar`
            : `Base S/ ${apertura.toFixed(0)} · Gastos −S/ ${egHoy.toFixed(0)}`;

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 shrink-0">
            <TarjetaIndicador
                etiqueta="Ingresos del turno"
                valor={puedeResumenCaja ? `S/ ${ingHoy.toFixed(2)}` : 'Sin permiso'}
                subtexto={
                    puedeResumenCaja
                        ? can('reportes.ver_historicos')
                            ? comparativa.texto
                            : `${operacionesHoy} cobros en el turno`
                        : 'Consulta con el administrador'
                }
                tonoSubtexto={puedeResumenCaja ? comparativa.tono : undefined}
                icono={<TrendingUp size={20} />}
                tono="crear"
            />
            <TarjetaIndicador
                etiqueta="Caja física actual"
                valor={valorCaja}
                subtexto={puedeBalance ? subtextoCaja : 'Consulta con el administrador'}
                icono={<Wallet size={20} />}
                tono="historial"
                desactualizado={puedeBalance && balanceDudoso}
                avisoDesactualizado={`sin confirmar · ${hace(balanceActualizadoEn)}`}
                tituloAviso={
                    balanceActualizadoEn
                        ? `Último dato del servidor: ${horaDe(balanceActualizadoEn)}`
                        : 'Todavía sin respuesta del servidor'
                }
            />
            <TarjetaIndicador
                etiqueta="Aforo en sala"
                valor={visitasActivas}
                subtexto={`${cuentasActivas} cuentas · ${personasHoy > 0 ? `${personasHoy} ingresos hoy` : `${duchasActivas} en ducha`}`}
                icono={<Users size={20} />}
                tono="stock"
            />
            {puedeResumenCaja ? (
                <TarjetaIndicador
                    etiqueta="Ticket promedio"
                    valor={`S/ ${ticketProm.toFixed(2)}`}
                    subtexto={`${operacionesHoy} ${operacionesHoy === 1 ? 'operación' : 'operaciones'} · ${llavesPendientes} llaves en uso`}
                    icono={<Receipt size={20} />}
                    tono="editar"
                    destacado={llavesPendientes > 0 && operacionesHoy === 0}
                />
            ) : (
                <TarjetaIndicador
                    etiqueta="Llaves pendientes"
                    valor={llavesPendientes}
                    subtexto="por devolver al control"
                    icono={<Key size={20} />}
                    tono={llavesPendientes > 0 ? 'editar' : 'neutro'}
                    destacado={llavesPendientes > 0}
                />
            )}
        </div>
    );
};

export default ResumenIndicadores;
