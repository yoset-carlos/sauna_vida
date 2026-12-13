import MovimientoManualModal from './caja/MovimientoManualModal';

interface Props {
    onClose: () => void;
    onSuccess: () => void;
}

/** Egreso manual de caja. La UI vive en `caja/MovimientoManualModal`. */
const RegistrarGastoModal = ({ onClose, onSuccess }: Props) => (
    <MovimientoManualModal tipo="egreso" onCerrar={onClose} onExito={onSuccess} />
);

export default RegistrarGastoModal;
