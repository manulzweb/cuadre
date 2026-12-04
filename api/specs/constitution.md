# Constitución de Cuadre POS

## Producto

Cuadre POS es un SaaS multi-tenant de operación de ventas para pymes. Retail, Gastronomía y B2B comparten una sola API y activan módulos de acuerdo con el flujo de negocio.

## Stack acordado

- NestJS y TypeScript para la API.
- PostgreSQL y TypeORM para persistencia.
- Redis para sesiones, revocación y rate limiting.
- Better Auth para identidad y un JWT de NestJS para acceso operativo.
- Angular para POS y plataforma.

## Estándares de desarrollo

- Controller para transporte, DTO para contrato y validación, servicio para reglas y DAO o repositorio para persistencia cuando aporta claridad.
- El contexto autenticado determina el tenant. Todas las operaciones de un tenant se ejecutan bajo su rol de PostgreSQL y dentro del alcance transaccional.
- Las operaciones financieras son trazables. El servidor calcula importes y determina autorizaciones.
- Cada módulo documenta el comportamiento, los criterios de aceptación, el plan y las tareas en `specs/features/`.
- Para declarar completo un flujo se revisan las ramas de error, las validaciones y la persistencia. La compilación complementa la revisión de código. Los flujos que dependen de PostgreSQL, Redis o un proveedor requieren verificación con esas dependencias.
