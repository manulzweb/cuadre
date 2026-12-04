# Arquitectura de Cuadre POS

## Límites de la aplicación

Cuadre POS usa una API NestJS independiente del frontend Angular. Las rutas operativas viven en `/api/v1`, las rutas de autenticación en `/api/auth` y la salud del proceso en `/health` y `/health/ready`. El backend se despliega en OCI.

- **Plataforma** administra tenants, identidades, membresías, planes, suscripciones, cupones y auditoría del SaaS.
- **Núcleo POS** concentra catálogo, precios, inventario, caja, venta, pagos, devoluciones y gastos. Los modelos operativos comparten estas reglas.
- **Retail** agrega acceso rápido y venta por peso. **Gastronomía** agrega mesas, pedidos y comandas. **B2B** agrega cotizaciones, precios por volumen, crédito y remisiones. El servidor exige el feature flag correspondiente además de los permisos.

## Dependencias y persistencia

Los controllers validan y entregan DTOs. Los servicios aplican reglas de dominio y coordinan operaciones. El acceso a datos del negocio usa el manager del `QueryRunner` de la petición, disponible vía `AsyncLocalStorage`. El pool de plataforma consulta únicamente datos centrales y las tareas DDL usan credenciales administrativas separadas.

En una sola base PostgreSQL, `platform` contiene datos centrales y cada negocio usa `tenant_<id>`. El API deriva schema y rol de un identificador validado que proviene de la sesión autenticada. En la transacción activa aplica `SET LOCAL ROLE` y `SET LOCAL search_path`. El rol asignado tiene permisos sobre su propio schema. El rol de conexión del pool compartido puede seleccionar esos roles, por lo que la protección de su credencial y la validación del contexto son parte del aislamiento.

Los schemas de negocio guardan referencias lógicas a identidades centrales. Una restauración individual valida esas referencias y la versión del schema antes de reabrir las operaciones. Los cambios de base se aplican mediante migraciones versionadas.

## Límites transaccionales

- La confirmación de venta coordina turno, ítems, pagos, crédito y movimientos de inventario en una sola transacción. Los reintentos usan una clave de idempotencia.
- Las ventas confirmadas conservan importes, impuestos y costos aplicados en ese momento. Las anulaciones y devoluciones generan movimientos compensatorios y auditoría.
- Un pago manual del POS y un cobro de suscripción SaaS tienen flujos separados. Una referencia o un QR de pago del POS no confirma una transacción en una pasarela.
- Redis mantiene sesiones revocables y rate limiting. PostgreSQL conserva el estado financiero del POS.
