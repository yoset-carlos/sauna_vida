# Guía: cargar los costos de los productos

**Para quién:** el Administrador del sistema.
**Cuánto toma:** una tarde la primera vez. Después, nada.
**Necesitas:** saber cuánto te cuesta comprar cada producto.

---

## Por qué hace falta

El sistema sabe a qué **vendes** cada producto, pero no sabe cuánto te **costó** comprarlo.

Sin ese dato, el reporte de Ganancias hace esta cuenta:

```
Vendiste una cerveza a S/8
Te costó:  el sistema no lo sabe → asume S/0
Ganancia:  S/8            ← mentira
```

Con el costo cargado:

```
Vendiste una cerveza a S/8
Te costó:  S/5
Ganancia:  S/3            ← esto sí es tu ganancia
```

**Mientras no cargues los costos, el reporte de Ganancias dice que ganas el 100 % de todo
lo que vendes.** No sirve para decidir qué producto conviene y cuál no.

---

## Los pasos

### 1. Entra como Administrador

La pantalla de costos **no aparece** si entras como Recepcionista.

### 2. Ve a la pestaña **Inventario**

### 3. Abre **Costos pendientes**

Verás la lista de los productos que todavía no tienen costo, con su precio de venta y
cuántas unidades hay:

```
  Producto                Precio venta   Stock
  ------------------------------------------------
  Cerveza Cusqueña            S/ 8.00      24     [ ____ ]
  Gaseosa                     S/ 5.00      30     [ ____ ]
  Sandalia mujer              S/ 2.00     474     [ ____ ]
  Toalla (alquiler)           S/ 3.00      15     [ ____ ]
```

### 4. Escribe cuánto te cuesta **una unidad**

Ojo con esto, que es donde más se equivoca la gente:

| Si compras… | El costo por unidad es… |
|---|---|
| Una caja de 24 cervezas por S/60 | **S/60 ÷ 24 = S/2.50** |
| Un paquete de 12 gaseosas por S/36 | **S/36 ÷ 12 = S/3.00** |
| Una toalla suelta por S/9 | **S/9** |

**Siempre lo que te cuesta UNA sola unidad**, no lo que pagas por el paquete entero.

### 5. Guarda

No hace falta llenarlos todos de una vez. Puedes guardar lo que tengas y volver mañana:
los que dejes en blanco siguen apareciendo en la lista.

---

## Cómo saber que quedó bien

Entra a **Reportes → Ganancias**. Fíjate en dos cosas:

1. El aviso de **«productos sin costo»** debe ir bajando hasta llegar a cero.
2. El **margen** ya no debe decir 100 %. Un margen realista en bebidas suele estar entre
   el 40 % y el 60 %; si te sale 95 %, revisa ese producto — casi seguro le pusiste el
   costo mal.

---

## De aquí en adelante: no lo vuelvas a hacer a mano

**Registra tus compras en la pestaña Compras.** Cuando lo haces, el sistema calcula el
costo solo y lo va promediando con lo que ya tenías.

Ejemplo real:

```
Tenías:  10 cervezas que te costaron S/2.00 cada una
Compras: 24 cervezas a S/2.50 cada una

El sistema calcula solo:
  (10 × 2.00 + 24 × 2.50) ÷ 34 = S/2.35 por unidad
```

Eso se llama **costo promedio ponderado**, y es el número correcto: describe lo que te
costó de verdad el stock que tienes ahora mismo.

Al registrar la compra, además:

- **el stock sube solo** — no hay que ajustarlo a mano;
- si marcas **«pagado de caja»**, sale el egreso del turno automáticamente;
- queda el registro de qué proveedor, qué documento y qué día.

**La pestaña Compras es la única forma de que el costo se mantenga correcto solo.** Si
ingresas mercadería con un ajuste de stock, el sistema suma las unidades pero no sabe
cuánto pagaste, así que el costo se queda como estaba.

---

## Preguntas que suelen salir

**¿Y si un producto no lo compro, lo preparo?** (un café, un jugo)
Marca el producto como **«requiere preparación»**. Esos no llevan stock ni costo: el
sistema los trata aparte y no aparecen en la lista de costos pendientes.

**¿Y si me equivoco al escribir un costo?**
Se corrige registrando la compra correcta por la pestaña Compras. El costo del catálogo
no se edita a mano a propósito: si se pudiera, el valor del inventario dejaría de
corresponder con lo que realmente pagaste por él.

**¿Los servicios (entradas, duchas, masajes) necesitan costo?**
No. No hay mercadería que comprar. Su ingreso es utilidad completa en el reporte — el
agua, la leña y los sueldos se restan una sola vez como gastos operativos.

**¿Esto cambia los reportes de meses pasados?**
No, y es a propósito. Cada venta guardó el costo que había **el día que se hizo**. Cargar
el costo hoy afecta a las ventas de hoy en adelante, no reescribe lo ya reportado.

---

## Si prefieres que lo carguemos de una vez

Pásame una lista así y los cargo yo:

```
Cerveza Cusqueña   5.00
Gaseosa            3.00
Sandalia mujer     1.20
Toalla             9.00
```

El precio por **unidad**, no por paquete.
