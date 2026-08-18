/**
 * Capa de UI compartida del sistema.
 *
 * Todo lo visual (color, radio, sombra, espaciado de controles) sale de aquí.
 * Si una pantalla necesita un color, se pide un `tono` semántico; no se
 * escriben clases de color a mano en los módulos.
 */
export { Modal } from './Modal';
export { Boton } from './Boton';
export { BotonIcono } from './BotonIcono';
export { Campo } from './Campo';
export { Tarjeta } from './Tarjeta';
export { Insignia } from './Insignia';
export { Tabs } from './Tabs';
export type { Pestana } from './Tabs';
export {
    TONOS,
    TONO_POR_TIPO,
    tonoDeTipo,
    COLORES_GRAFICO,
    cx,
    type Tono,
} from './tokens';
