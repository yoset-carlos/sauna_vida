# S03 y S04 — matriz de los 67 criterios

Fecha: 13/12/2026. Rama `security/s03-s04-authentication`, base `7661a244`. Un check significa **verificado localmente** con el alcance indicado; no certifica producción. Sin crear otra base local. No se modificó la lógica financiera ni se borró historial del negocio.

## S03 — 27 criterios

- [x] **S03-01** Una sola sesión activa por trabajador. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-02** Dos inicios simultáneos no mantienen dos sesiones válidas. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-03** Duración configurable de 12 horas inicialmente. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-04** Servidor rechaza sesiones vencidas por límite absoluto. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-05** Sin bloqueo por inactividad. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-06** Aviso configurable de 10 minutos inicialmente. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-07** Renovación solo verificando credenciales. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-08** Autorización de sesión anterior invalidada e identificador regenerado. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-09** Modal conserva operación pendiente. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-10** Un 401 antiguo no invalida una sesión nueva. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-11** Cambios sensibles revocan sesiones. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-12** Modificar solo el nombre no revoca. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-13** Administrador puede cerrar sesiones remotamente. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-14** Revocaciones registradas. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-15** Sin permisos no se pueden revocar sesiones ajenas. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-16** No autenticar mediante datos locales sin validar. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-17** No permitir nuevas transacciones offline. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-18** Reconexión verifica sesión y estado de caja. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S03-19** No perder operaciones pendientes preexistentes. El control conserva la cola ficticia y bloquea reenvíos; falta conciliar los pendientes existentes de cada equipo.
- [x] **S03-20** Caja permanece abierta al cerrar sesión. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-21** Siguiente trabajador utiliza misma caja. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-22** No duplicar cobros ni ventas al reautenticarse. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-23** Visitas activas intactas. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-24** Reportes consolidados funcionan. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-25** Limpieza de sesiones vencidas y revocadas funciona. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-26** No registrar contraseñas, cookies, tokens completos ni referencias reutilizables. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S03-27** Pruebas de regresión satisfactorias. PHPUnit completo: 179 pruebas y 740 aserciones, sin omisiones; Playwright de seguridad: 11/11.
## S04 — 40 criterios

- [x] **S04-01** El login utiliza sesiones nativas de Laravel y Sanctum SPA. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-02** El frontend no recibe tokens Bearer de autenticación. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-03** No se almacenan credenciales en localStorage, sessionStorage ni IndexedDB. Se retiró la escritura nueva; los datos heredados se conservan hasta conciliar cada equipo.
- [x] **S04-04** Recargar la aplicación conserva una sesión válida tras verificarla con Laravel. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-05** Los tokens Bearer antiguos no permiten acceder a las rutas protegidas de la SPA. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-06** Las migraciones de sesiones y registros de seguridad funcionan correctamente. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-07** Laravel utiliza el controlador de sesiones database. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-08** Existe una restricción única para el control de sesión por trabajador. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-09** Los registros no contienen contraseñas ni credenciales reutilizables en auditoría. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-10** Existe un mecanismo seguro de limpieza y retención de sesiones y eventos. Limpieza probada y programada en código; falta verificar cron en hosting y acordar retención de auditoría.
- [ ] **S04-11** La cookie de autenticación es HttpOnly y Secure en producción. Atributos verificados con HTTPS local; falta comprobar la cookie servida por producción.
- [x] **S04-12** SameSite, Path y alcance del dominio cumplen la configuración aprobada. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-13** La sesión funciona con el mismo dominio de React y Laravel. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-14** Los orígenes permitidos se configuran independientemente por entorno. CORS_ALLOWED_ORIGINS por entorno implementado; falta inventario y confirmación de dominios reales (S11).
- [x] **S04-15** La ruta CSRF llega a Laravel sin interferencias de React Router. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-16** Las solicitudes legítimas con protección CSRF válida funcionan. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-17** Las solicitudes protegidas con CSRF inválido son rechazadas sin cambios financieros. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-18** Se revisan los mecanismos de representación de HTML y URLs no confiables. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-19** La política CSP se evalúa en modo Report-Only antes de aplicarla. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-20** La CSP efectiva conserva reportes, fuentes y demás funcionalidades legítimas. CSP Report-Only preparada; falta observación de recursos, impresión y reportes en hosting.
- [x] **S04-21** AuthContext confirma la identidad mediante Laravel. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-22** Una pérdida de conexión bloquea las operaciones protegidas sin recuperar identidad offline. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-23** El cambio de trabajador aísla y limpia cachés, contextos y respuestas antiguas. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-24** Se conservan únicamente preferencias persistentes no sensibles. Solo preferencias nuevas persisten; la excepción transitoria conserva pendientes y respaldos heredados.
- [x] **S04-25** El cierre de sesión y la coordinación entre pestañas no reactivan ni invalidan accidentalmente otra sesión. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-26** Los inicios simultáneos mantienen una única sesión autorizada y un intento fallido no revoca la existente. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-27** El vencimiento absoluto de 12 horas se cumple incluso con actividad continua. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-28** La advertencia de 10 minutos y la renovación mediante contraseña funcionan. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-29** Los cambios sensibles, bajas y cierres remotos revocan la sesión conforme a S03. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-30** El vencimiento durante un cobro conserva únicamente el borrador protegido del mismo trabajador y no reenvía automáticamente la operación. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-31** Se identifican consumidores de tokens y operaciones offline pendientes antes de migrar. Consumidores del repositorio revisados; falta inventario externo y de equipos.
- [ ] **S04-32** Los cobros pendientes son conciliados sin pérdidas ni duplicaciones. Flujo de conciliación implementado; no se han conciliado pagos reales de otros equipos.
- [ ] **S04-33** Se retiran los datos sensibles persistentes y los mecanismos de contingencia tras la conciliación. Retirada preparada; la eliminación definitiva depende de conciliación por equipo.
- [ ] **S04-34** La migración coordinada conserva caja, trabajadores e historial y exige un nuevo login. Procedimiento coordinado preparado; no se activó en producción.
- [ ] **S04-35** Existe un respaldo y procedimiento de recuperación que no reactiva credenciales revocadas ni pierde operaciones reales. Respaldo local existente y recuperación documentada; no se restauró sobre datos con operaciones posteriores.
- [ ] **S04-36** PHPUnit verifica autenticación, revocación, concurrencia y regresiones con MySQL aislado. Autorización del responsable: PHPUnit usó la base local existente, sin otra base; aislamiento efímero solo configurado para CI, no ejecutado remotamente.
- [x] **S04-37** Playwright verifica cookies, CSRF real, cambio de usuario y pérdida de conexión. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [x] **S04-38** Los controles estáticos detectan almacenamiento inseguro y sus excepciones están justificadas. Verificación local: código, PHPUnit y/o Playwright; evidencia y alcance en la guía de seguridad.
- [ ] **S04-39** GitHub Actions ejecuta las comprobaciones sin acceder ni desplegar a producción. Workflow configurado sin despliegue ni secretos operativos; falta ejecución remota autorizada.
- [x] **S04-40** Los módulos financieros superan sus regresiones y los resultados, rendimiento y limitaciones quedan documentados. PHPUnit completo y medición local documentados; no certifican el hosting.

## Evidencias ejecutadas

| Comprobación | Resultado |
| --- | --- |
| PHPUnit, MySQL local existente, sesiones database | 179/179 aprobados, 740 aserciones; ninguna omisión |
| Playwright Chromium, HTTPS local y CSRF activo | 11/11 aprobados |
| TypeScript y Vite | Compilación aprobada |
| Política de almacenamiento y cuatro casos ficticios | Aprobados |
| Archivos públicos y cuatro casos ficticios | Aprobados |
| Laravel Pint, archivos PHP afectados | Aprobado |
| Gitleaks redactado y hook con secreto ficticio | Aprobados |

Las 10 condiciones inicialmente omitidas por caja abierta se ejecutaron después mediante transacciones InnoDB en la misma conexión, con rollback y comprobación del estado original de la caja. No se cierra permanentemente el turno existente. Tampoco se ha ejecutado toda la suite financiera histórica de Playwright; las regresiones de esos módulos se ejecutaron con PHPUnit.

## Rendimiento

Diez consultas calentadas de identidad por alternativa, mismo MySQL local y loopback: Bearer anterior mediana 62,77 ms (máximo 79,22 ms); sesión MySQL por HTTPS local mediana 59,41 ms (máximo 89,18 ms). Muestra pequeña de desarrollo, con proxy TLS: no demuestra una mejora de velocidad ni representa el hosting. No se observó regresión material en esta muestra.

## Evidencia que falta

Activación en hosting, ejecución remota de CI y protección de main (H04), inventario externo Bearer y equipos/colas, conciliación real, cron/retención, CSP y periféricos, restauración verificada y observación operativa del rendimiento. No se solicitó ni se asumió autorización para esas intervenciones. Ver [procedimiento y archivos afectados](../seguridad-s03-s04.md).
