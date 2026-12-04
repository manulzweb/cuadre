# Extensions Implementation Plan

## Components

- `FeatureFlagGuard`, `@RequireFeature()` y `FeatureFlagResolver`
- Puerto `TENANT_ENTITY_MANAGER` basado en ALS/QueryRunner
- `RetailController` y `RetailService`
- Entidad `RetailQuickAccessItem` y contrato `WeighedLineContract`
- `GastronomyController` y `GastronomyService`
- Entidades de mesas, cuentas, ítems, comandas y divisiones
- `B2BController` y `B2BService`
- Entidades de cotizaciones, remisiones, crédito y outbox
- Contratos `CreateSaleFromSourceCommand` y `VolumePricePort`
- Template de migración tenant

## Implementation Steps

1. Obtener el manager tenant desde el token canónico de infraestructura.
2. Validar el feature flag antes de entrar al controlador.
3. Implementar cuadrícula y normalización de peso Retail.
4. Implementar bloqueo de mesa y ciclo de cuenta/comanda.
5. Validar distribución completa de cuenta por cantidades escaladas.
6. Implementar ciclo de cotización y cálculo monetario exacto.
7. Emitir conversión mediante outbox idempotente.
8. Implementar remisiones y validación de crédito.
9. Registrar entidades en el módulo dinámico sin resolver datos con repositorios globales.
10. Ejecutar el template SQL mediante el runner de schemas tenant.
11. Verificar manualmente límites de módulos, transiciones y aislamiento.

## Security Constraints

- Nunca aceptar `tenantId`, schema ni rol PostgreSQL desde body, path o header.
- Nunca interpolar nombres de schema desde este módulo.
- Nunca incluir precios en comandas de cocina.
- Nunca usar `number` para persistir o sumar dinero.
- Nunca marcar una cotización convertida antes de confirmar el `saleId`.
- Nunca crear una FK desde el schema tenant hacia `platform`.
