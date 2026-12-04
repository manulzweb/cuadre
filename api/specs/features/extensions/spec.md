# Extensions Specification

## Requirements

- Todas las tablas viven en el schema activo del tenant y no contienen `tenant_id`.
- Todo acceso usa el `EntityManager` del `QueryRunner` actual, obtenido desde
  `TENANT_ENTITY_MANAGER`; ningún servicio usa repositorios globales.
- Cada endpoint exige el `feature_flag` correspondiente y un contexto autenticado.
- Retail permite una cuadrícula ordenada de productos y cantidades de peso con máximo tres decimales.
- Gastronomía gestiona mesas, cuentas abiertas, ítems/modificadores, comandas sin precios y división exacta de cuenta.
- Una mesa solo puede tener una cuenta activa.
- B2B gestiona cotizaciones, aceptación, conversión idempotente por evento, remisiones y perfiles de crédito.
- Los precios y totales se calculan como enteros escalados; nunca con coma flotante.
- Las referencias a ventas, clientes, productos y usuarios son identificadores lógicos sin FK a `platform` ni a otros módulos.
- La integración con ventas usa un contrato estable y outbox; no existe import circular.

## Business Rules

- Solo se modifican cotizaciones `DRAFT`; solo una `ACCEPTED` vigente puede solicitar conversión.
- Solicitar dos veces la conversión devuelve el mismo evento pendiente.
- La comanda captura nombre de modificadores, cantidad y notas, pero nunca precios.
- Una división debe asignar exactamente el total de cada ítem activo.
- Las transiciones de cocina son: `PENDING -> PREPARING -> READY -> DELIVERED`; se puede cancelar antes de `READY`.
- La elegibilidad de crédito es falsa si el perfil está bloqueado o si el monto supera el cupo disponible.

## Acceptance Criteria

- Un feature deshabilitado responde `403 FEATURE_DISABLED`.
- Una consulta ejecutada sin contexto tenant no obtiene un repositorio global alternativo.
- Dos aperturas concurrentes de la misma mesa no crean dos cuentas activas.
- Una comanda no contiene `unitPrice` ni totales.
- Una división incompleta responde `400 INCOMPLETE_BILL_SPLIT`.
- Una cotización vencida no puede aceptarse ni convertirse.
- Una conversión produce un único `QUOTE_CONVERSION_REQUESTED` por cotización.
- El template SQL puede ejecutarse repetidamente en un schema tenant.
