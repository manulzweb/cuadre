# SaaS Discounts Implementation Plan

## Components

- `BillingModule`, `DiscountController`, `DiscountService`, `DiscountAdminGuard`.
- `CreateSaasDiscountDto`, `DisableSaasDiscountDto`.
- `platform.saas_discounts`, `platform.discount_redemptions`, `platform.audit_logs`.

## Implementation Steps

1. Ejecutar la migración central después de crear `platform.tenants` y `platform.users`.
2. Exponer las rutas administrativas bajo `/api/v1/platform/discounts`.
3. Crear o desactivar el cupón y guardar auditoría en una única transacción.
4. Consultar cupones y redenciones con cursor `beforeId` y hasta 50 registros por página.
5. Integrar reservas, vencimiento y redenciones con la pasarela una vez definidos el proveedor y el flujo de checkout. Verificar monto, moneda, factura, vigencia y límites bajo concurrencia.

## Security Constraints

- Acceso por JWT con sesión Redis, canal plataforma y rol `SUPERADMIN`.
- El actor de auditoría se toma de la identidad verificada.
- El identificador de factura y el ahorro proceden del flujo verificable de suscripción.
