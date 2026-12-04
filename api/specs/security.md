# Seguridad de Cuadre POS

## Identidad y sesión

El [contrato de autenticación](auth-contract.md) define tiempos, cookies, rotación y errores. Better Auth gestiona identidad y MFA. La sesión operativa de cada canal vive en Redis y el JWT de acceso viaja en `Authorization: Bearer`.

Las rutas privadas validan la firma, el vencimiento, el canal y la sesión revocable. Redis operativo sin sesión válida implica `401`. Un fallo de Redis durante una verificación obligatoria implica `503`. Las rutas públicas se declaran explícitamente.

## Canales y permisos

- POS y plataforma tienen cookies, roles y sesiones independientes. Las rutas que consumen cookies validan CSRF y el origen correspondiente.
- El SuperAdmin administra el SaaS desde plataforma. Los roles del negocio se obtienen de la membresía activa del tenant.
- Un canal, tenant, rol o permiso suministrado por el cliente requiere validación contra el contexto autenticado. El registro público no asigna privilegios administrativos.

## Aislamiento y trazabilidad

- El rol activo de PostgreSQL solo accede al schema operativo asignado. El pool de plataforma usa sus propias credenciales. Las tareas DDL requieren una credencial administrativa separada.
- La aplicación valida y deriva los identificadores del schema y el rol. Los valores de negocio se pasan como parámetros de consulta.
- Las acciones sensibles guardan actor, fecha y motivo. Los logs excluyen tokens, contraseñas, cookies, cadenas de conexión y claves.
