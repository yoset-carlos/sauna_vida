# Checklist manual

Para ejecutar en el mostrador, con la aplicación real. Cubre lo que ninguna prueba
automática puede comprobar: que el ticket térmico sale legible, que el temporizador avisa
a tiempo, que recepción entiende los mensajes de error.

**Antes de empezar:** haz un respaldo de la base si vas a probar en producción.
En local, `docs/_backup/saunavida_20260816.sql` ya lo es.

**Convención:** llama a todo lo que crees `PRUEBA <lo que sea>`, para poder borrarlo
después.

Marca con ✅ lo que funciona, ❌ lo que no, y anota qué viste.

---

## 1 · Acceso

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 1.1 | Entrar con usuario y contraseña correctos | Llega al panel | |
| 1.2 | Entrar con la contraseña mal | «Las credenciales son incorrectas», sigue en el login | |
| 1.3 | Fallar 7 veces seguidas con el mismo usuario | Al 7.º: «Demasiados intentos fallidos. Vuelve a probar en N segundos» | |
| 1.4 | Con otro usuario, entrar bien mientras el anterior está bloqueado | Entra sin problema (el bloqueo es por usuario, no por equipo) | |
| 1.5 | Esperar el minuto y entrar bien | Entra | |
| 1.6 | Entrar como **Recepcionista** | **No** aparece la pestaña Usuarios | |
| 1.7 | Como Recepcionista, buscar Compras o Ganancias | No están visibles | |
| 1.8 | Cerrar sesión | Vuelve al login; el botón atrás no devuelve al panel | |

## 2 · Apertura de caja

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 2.1 | Entrar sin caja abierta | El panel se ve difuminado tras el modal de apertura | |
| 2.2 | Intentar usar el sistema sin abrir caja | No deja | |
| 2.3 | Abrir con el fondo fijo real (ej. S/200) | Se abre; el saldo esperado arranca en 200 | |
| 2.4 | Mirar el listado de movimientos | Aparece «Apertura de caja» por S/200 | |
| 2.5 | Intentar borrar ese movimiento de apertura | **Lo rechaza** con un mensaje que explica por qué | |

## 3 · Ingreso de un cliente

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 3.1 | Buscar por un DNI que ya existe | Rellena nombre y teléfono | |
| 3.2 | Buscar por un DNI nuevo (8 dígitos reales) | Trae el nombre desde Factiliza | |
| 3.3 | Buscar por el **número de llave** de alguien que está dentro | Muestra de quién es esa cuenta | |
| 3.4 | Buscar algo inexistente | «Cliente no encontrado», sin reventar | |
| 3.5 | Registrar 2 adultos + 1 niño con una llave | Cuenta abierta con S/25 de entradas | |
| 3.6 | Intentar asignar una llave que ya está en uso | Mensaje claro de que no está disponible (**no** un error crudo) | |
| 3.7 | Registrar marcando **invitado** | Las entradas salen a S/0 | |
| 3.8 | Registrar marcando **solo ducha** | No cobra entrada | |
| 3.9 | **Anotar el stock** de una bebida, registrar un ingreso cargando 2 unidades | **El stock baja en 2** | |
| 3.10 | Mirar Inventario → Kardex de ese producto | Hay una fila de salida de 2 unidades | |
| 3.11 | Registrar con adelanto de S/20 en efectivo | Se cobra | |
| 3.12 | Mirar el listado de caja | El adelanto aparece **una sola vez** y **no** deja editarlo | |

## 4 · Consumos y comandas

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 4.1 | Agregar una bebida a una cuenta abierta | Se suma al total; el stock baja | |
| 4.2 | Agregar un producto **que requiere preparación** | Aparece en pedidos pendientes | |
| 4.3 | Imprimir la comanda | **El ticket sale legible en la térmica** | |
| 4.4 | Marcar el pedido como entregado | Sale de pendientes | |
| 4.5 | Marcarlo entregado otra vez | Lo rechaza («ya estaba entregado») | |
| 4.6 | Agregar un producto sin stock suficiente | Lo rechaza y **no** deja el consumo a medias | |
| 4.7 | Borrar un consumo cargado por error | El stock vuelve; aparece una «devolución» en el kardex | |
| 4.8 | Registrar una multa por rotura (vaso, S/35) | Se suma a la cuenta | |

## 5 · Duchas y temporizadores

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 5.1 | Cargar una ducha con control de tiempo | Aparece en el panel de duchas activas | |
| 5.2 | Iniciar el temporizador | Empieza la cuenta atrás | |
| 5.3 | Intentar iniciarlo otra vez | Lo rechaza | |
| 5.4 | **Esperar a que termine** | **El aviso salta a tiempo y se ve/oye desde el mostrador** | |
| 5.5 | Cambiar de pestaña y volver | El temporizador sigue bien, no se reinicia | |

## 6 · Llaves y alquileres

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 6.1 | Cambiar la llave de una cuenta activa | La vieja queda disponible, la nueva en uso | |
| 6.2 | Buscar el historial de una llave por su número | Muestra el último dueño y los anteriores | |
| 6.3 | Alquilar una toalla | Se cobra y **el stock de toallas baja** | |
| 6.4 | Intentar cerrar la cuenta sin devolverla | Lo rechaza indicando cuántos artículos faltan | |
| 6.5 | Devolver la toalla y cerrar | Deja cerrar | |
| 6.6 | Reportar un alquiler como perdido | Cobra la multa | |
| 6.7 | Reportarlo perdido **otra vez** | Lo rechaza (no cobra dos multas) | |
| 6.8 | Reportar una **llave** perdida | Cobra S/20 y la llave pasa a «perdido» | |
| 6.9 | Cerrar esa cuenta y mirar las llaves disponibles | **La llave perdida NO vuelve a estar disponible** | |
| 6.10 | Reponerla a mano desde Ajustes → Llaves | Vuelve a disponible | |

## 7 · Cobro y cierre de cuenta

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 7.1 | Ver una cuenta abierta | Consumido, pagado y saldo pendiente cuadran con lo cargado | |
| 7.2 | Cobrar en efectivo | Se registra; el saldo de caja sube | |
| 7.3 | Cobrar en Yape | Se registra; **el efectivo del cajón NO cambia** | |
| 7.4 | Cobrar mixto (ej. S/50 efectivo + S/30 Yape) | Solo los S/50 suman al efectivo | |
| 7.5 | Cobrar mixto con las cifras descuadradas | Lo rechaza con un mensaje claro | |
| 7.6 | Imprimir el ticket de pago | **Sale legible en la térmica** | |
| 7.7 | Intentar cerrar una cuenta **con saldo pendiente** | **Lo rechaza e indica cuánto falta** | |
| 7.8 | Confirmar el cierre forzado (cortesía) | Deja cerrar | |
| 7.9 | Cobrar del todo y cerrar | Cierra; las llaves se liberan | |
| 7.10 | Buscar la cuenta cerrada en el historial | Aparece en visitas finalizadas | |

## 8 · Venta directa de barra

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 8.1 | Vender 2 bebidas a alguien sin cuenta | Se cobra; el stock baja en 2 | |
| 8.2 | Vender en mixto | El reparto cuadra | |
| 8.3 | En el listado de caja, **abrir el detalle de esa venta** | **Muestra los productos, no un error** | |
| 8.4 | Comprobar el kardex del producto | Hay una fila de salida por venta | |

## 9 · Reajuste de caja

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 9.1 | Registrar un gasto (S/50, compra de hielo) | Baja el saldo en efectivo | |
| 9.2 | Intentar registrar un gasto con monto **negativo** | Lo rechaza | |
| 9.3 | Registrar un ingreso extra | Sube el saldo | |
| 9.4 | Editar un movimiento manual | Se guarda | |
| 9.5 | Intentar editar el movimiento de un **cobro** | Lo rechaza | |
| 9.6 | **Anular un ítem ya cobrado con el reajuste** | **Funciona: devuelve el stock y registra el egreso** | |
| 9.7 | Cambiar el medio de pago de un cobro | Solo cambia ese cobro | |
| 9.8 | **Hacer dos cobros seguidos y cambiar el medio del primero** | **El segundo sigue intacto en el listado** | |

## 10 · Cierre de turno

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 10.1 | **Contar el dinero del cajón a mano** | — | |
| 10.2 | Comparar con el saldo esperado del sistema | **Cuadran, o la diferencia se explica** | |
| 10.3 | Cerrar poniendo lo contado | Guarda teórico, contado y diferencia | |
| 10.4 | Generar el acta de cierre en PDF | **Se abre, se lee y los números cuadran** | |
| 10.5 | Comparar los cobros por Yape del acta con la app de Yape | Coinciden uno a uno | |
| 10.6 | Mirar el historial de cajas | El turno aparece con su diferencia | |

## 11 · Inventario

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 11.1 | Crear un producto con stock inicial y costo | Aparece con su stock | |
| 11.2 | Ver su kardex | Hay una fila «inicial» por el stock de alta | |
| 11.3 | Crear un producto **sin costo** | Dice «sin costo», no S/0 | |
| 11.4 | Abrir Costos pendientes (como Administrador) | Ese producto está en la lista | |
| 11.5 | Cargarle el costo | Desaparece de la lista y queda en el kardex | |
| 11.6 | Ajustar stock **sin poner motivo** | Lo rechaza | |
| 11.7 | Registrar una merma con motivo | Baja el stock y queda en el kardex | |
| 11.8 | Cambiar el precio de un producto | Queda en el historial de precios | |
| 11.9 | Cambiar el precio de un **servicio** | **También queda en el historial** | |
| 11.10 | Comparar «stock bajo» del panel con el de Inventario | **Cuadran** | |

## 12 · Compras (solo Administrador)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 12.1 | Registrar 2 cajas de 24 latas a S/60 la caja | 48 unidades a S/2.50 cada una | |
| 12.2 | Ver el costo del producto | Se mezcló con el que había (promedio ponderado) | |
| 12.3 | Marcar «pagado de caja» | Sale el egreso de caja | |
| 12.4 | Mirar Ganancias | **El egreso NO aparece como gasto operativo** | |
| 12.5 | Anular una compra cuyo stock ya se vendió | Lo rechaza explicando cuántas unidades quedan | |
| 12.6 | Anular una compra íntegra | Baja el stock y devuelve el dinero a caja | |
| 12.7 | **Cerrar caja e intentar anular una compra pagada de caja** | **Lo rechaza: pide abrir caja para registrar la devolución** | |

## 13 · Reportes

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 13.1 | Generar el reporte de turno | Los totales cuadran con el arqueo | |
| 13.2 | Generar el reporte de inventario | Los más vendidos tienen sentido | |
| 13.3 | Abrir Ganancias (Administrador) | Se abre | |
| 13.4 | Si hay productos sin costo | **Lo dice de forma visible**, no da el margen por bueno | |
| 13.5 | **Reportar una llave perdida y volver a mirar Ganancias** | **La multa suma su importe UNA vez, no el doble** | |
| 13.6 | Comparar el gráfico de la serie diaria con la tabla de productos | **Los totales cuadran** | |
| 13.7 | Comprobar que el gráfico del panel no incluye pagos anulados | Cuadra con el acta | |

## 14 · Sin conexión

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 14.1 | Con el panel cargado, **desconectar internet** | Aparece el aviso de sin conexión | |
| 14.2 | Mirar el saldo y las visitas activas | **Se siguen viendo** (vienen del caché) | |
| 14.3 | Comprobar que no te expulsa al login | Sigues dentro | |
| 14.4 | Cobrar una cuenta sin conexión | Se encola; el saldo local se ajusta | |
| 14.5 | Abrir `/emergencia.html` | Muestra los mismos datos | |
| 14.6 | **Reconectar** | Los cobros encolados se envían en orden | |
| 14.7 | Comprobar en el sistema | Los pagos están registrados una sola vez | |

## 15 · Usuarios (solo Administrador)

| # | Paso | Resultado esperado | ✅/❌ |
|---|---|---|---|
| 15.1 | Crear una recepcionista | Se crea y puede entrar | |
| 15.2 | Crear un usuario con un nombre ya usado | «Ese nombre de usuario ya está en uso» (**en español**) | |
| 15.3 | Cambiarle la contraseña | Entra con la nueva | |
| 15.4 | Darse de baja a uno mismo | Lo rechaza | |
| 15.5 | Dar de baja al único administrador | Lo rechaza | |
| 15.6 | Dar de baja a una recepcionista | Ya no puede entrar | |
| 15.7 | Mirar el historial de cajas | **Su nombre sigue apareciendo en los turnos antiguos** | |
| 15.8 | Reactivarla | Vuelve a entrar | |

---

## Limpieza al terminar

```sql
-- Revisa antes de ejecutar
SELECT * FROM clientes WHERE nombre LIKE 'PRUEBA%';

DELETE FROM movimientos_caja WHERE descripcion LIKE '%PRUEBA%';
DELETE FROM consumos_visitas WHERE visita_id IN
  (SELECT id FROM visitas WHERE cliente_id IN
    (SELECT id FROM clientes WHERE nombre LIKE 'PRUEBA%'));
-- …y así con pagos, alquileres, llave_visita, visitas y clientes.
```

Después, comprobar que el conteo de `movimientos_caja` vuelve al valor de antes.

---

## Qué hacer con lo que salga ❌

Anota, para cada uno:

1. **Qué hiciste** — los pasos exactos
2. **Qué esperabas**
3. **Qué pasó** — el mensaje literal, o una foto de la pantalla
4. **Cuándo** — fecha y hora, para poder buscarlo en `storage/logs/laravel.log`
5. **Quién** — con qué usuario

Con eso se reproduce; sin eso, casi nunca.
