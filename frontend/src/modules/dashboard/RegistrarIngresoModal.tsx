import MovimientoManualModal from './caja/MovimientoManualModal';

interface Props {
    onClose: () => void;
    onSuccess: () => void;
}

/** Ingreso manual de caja. La UI vive en `caja/MovimientoManualModal`. */
const RegistrarIngresoModal = ({ onClose, onSuccess }: Props) => (
    <MovimientoManualModal tipo="ingreso" onCerrar={onClose} onExito={onSuccess} />
);

export default RegistrarIngresoModal;
