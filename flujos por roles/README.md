# Documentación funcional: flujos por roles

Esta carpeta describe qué hace actualmente el sistema de Sauna Tropical desde el punto de vista del negocio: quién interviene, qué acciones realiza, qué condiciones se comprueban y qué sucede ante los casos alternativos. Se preparó a partir de la revisión del sistema el 8 de diciembre de 2026. No fue posible comprobar los recorridos en funcionamiento por una restricción del entorno; los detalles que dependen de datos, configuración o uso real deben verificarse antes de considerarlos confirmados en operación.

## Índice

1. [Actores, roles y permisos](01-actores-y-roles.md)
2. [Ingreso y atención del cliente](02-ingreso-y-atencion.md)
3. [Consumos, servicios y devoluciones](03-consumos-y-servicios.md)
4. [Cobro, comprobantes y correcciones](04-cobro-y-comprobantes.md)
5. [Caja y cierre](05-caja.md)
6. [Productos, existencias y pérdidas](06-productos-y-perdidas.md)
7. [Reservas](07-reservas.md)
8. [Administración, reportes y personal](08-administracion-y-reportes.md)
9. [Casos de uso y escenarios por rol](09-casos-de-uso.md)

## Recorrido general

```mermaid
flowchart TD
    A[El trabajador inicia sesión] --> B[Selecciona su rol si tiene varios]
    B --> C[Recepción registra la entrada]
    C --> D[Se abre una cuenta para la visita]
    D --> E[Cocina o recepción registra consumos y servicios]
    E --> F[Recepción verifica llaves y artículos alquilados]
    F --> G{¿Hay pendientes?}
    G -- Sí --> H[Registrar devolución o pérdida]
    H --> F
    G -- No --> I[Recepción cobra el saldo]
    I --> J[Se registra el pago y corresponde comprobante según el caso]
    J --> K[Finaliza la visita]
    K --> L[Se consulta la venta o se imprime el comprobante]
    L --> M[Se cuenta y cierra la caja al terminar]
```

El recorrido puede incluir un pago anticipado al registrar la entrada. Una reserva puede existir antes de la visita. La caja debe estar abierta cuando corresponde cobrar.

## Alcance de las afirmaciones

- **Funcionamiento actual:** se describen las reglas encontradas en el sistema. Una regla no debe interpretarse como una política de negocio aprobada si el responsable aún no la ha confirmado.
- **Opciones visibles:** las acciones disponibles en pantalla dependen del rol seleccionado. Una persona con varios roles puede tener permisos adicionales por sus otros roles asignados.
- **Casos especiales:** se distinguen las opciones visibles del procedimiento habitual y las posibilidades excepcionales que todavía existen en el sistema.
- **Validación pendiente:** no se han comprobado los roles asignados actualmente a cada trabajador, los datos actuales ni cada escenario con usuarios reales.
