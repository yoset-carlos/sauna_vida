/**
 * Tarifas de entrada usadas por el modal de nuevo ingreso.
 *
 * Ojo: son las mismas cifras que el backend aplica por su cuenta en
 * ClienteIngresoController al crear los cargos de entrada (adulto S/ 10, nino S/ 5,
 * via Servicio::firstOrCreate, ignorando el precio del catalogo). Aqui solo sirven
 * para adelantar el total en pantalla. Si cambian alla, cambiarlas aqui.
 */
export const TARIFA_ADULTO = 10;
export const TARIFA_NINO = 5;
