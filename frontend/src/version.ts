/**
 * Version de la aplicacion.
 *
 * Fuente unica: la usan el aviso de novedades (para saber si al usuario le falta ver algo)
 * y el pie de Ajustes. Se escribe a mano al publicar, no se lee de package.json, que
 * quedo en 0.0.0 desde que Vite creo el proyecto y nadie mantiene.
 *
 * Al publicar una version nueva: subir este numero y agregar su entrada en
 * src/data/novedades.ts. Sin la entrada, el modal se abre vacio.
 */
export const APP_VERSION = '1.4.0';

export const APP_VERSION_FECHA = '2026-08-17';

/** Clave de localStorage donde se recuerda la ultima version que el usuario ya vio. */
export const CLAVE_VERSION_VISTA = 'saunavida_version_vista';
