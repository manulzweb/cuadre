# SaaS Discounts Specification

## Requirements

- El SuperAdmin SaaS usa el canal plataforma para crear, listar y desactivar cupones. El registro guarda el administrador, la fecha y un motivo.
- El código es único y contiene entre 3 y 40 caracteres. Se aceptan letras mayúsculas, números, guion y guion bajo.
- El descuento admite porcentaje o monto fijo. Un porcentaje de 12,50 % se envía como `"1250"` en `value`. Los montos fijos se expresan en unidades menores de COP.
- La vigencia admite fecha de inicio y fecha final opcional. La fecha final es exclusiva y posterior a la inicial. Ambas se envían con zona horaria.
- `maxUses: 1` define un cupón de un solo uso global. `maxUsesPerTenant: 1` permite un uso por tenant. Omitir un límite permite usos sin ese límite.
- `FIRST_PERIOD` y `RECURRING` registran el alcance comercial. `assignedTenantId` restringe el cupón a un tenant existente.
- El historial de redenciones contempla tenant, factura SaaS, administrador autorizante, fecha, motivo, moneda y ahorro. Su escritura depende del flujo de suscripciones y de la confirmación verificable del proveedor.

## Acceptance Criteria

- Un SuperAdmin de plataforma puede crear un cupón de un solo uso y consultar el registro.
- Un código duplicado devuelve `409 SAAS_DISCOUNT_CODE_EXISTS`.
- Una vigencia invertida, un porcentaje superior a 100 % o un monto no positivo se rechaza.
- Un segundo intento de desactivar el mismo cupón conserva el historial original.
- Cualquier rol o canal sin acceso administrativo recibe un rechazo.
