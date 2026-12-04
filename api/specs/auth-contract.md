# Cuadre POS - Contrato de autenticacion, cookies, CSRF y errores

Estado: **primer entregable para revision**. Este documento fija el contrato HTTP.
No implementa Redis, guards, rotacion real ni contexto transaccional por tenant.

## 1. Decisiones cerradas

- El access JWT vive en memoria del cliente y viaja en `Authorization: Bearer`.
- No existe cookie de access token.
- La cookie de refresh es la unica cookie de sesion operativa.
- El refresh queda acotado por la sesion, no por una duracion independiente.
- Duracion absoluta de sesion:
  - POS: 24 horas.
  - Plataforma: 12 horas.
- Inactividad maxima:
  - POS: 8 horas.
  - Plataforma: 2 horas.
- La rotacion del refresh conserva el `expiresAt` absoluto original de la sesion.
- La cookie de refresh nunca debe sobrevivir al `expiresAt` absoluto de la sesion.
- El duplicado de refresh dentro de la ventana de gracia de 3 segundos responde
  `409` con `code: REFRESH_TOKEN_DUPLICATE_IN_GRACE` y **sin `Set-Cookie`**.
- El tenant operativo se resuelve desde el claim firmado `tid`; un header no puede
  sustituir ese contexto.

## 2. Propuestas pendientes de confirmacion

- Montaje de Better Auth bajo `/api/auth/identity`.
- Asignación del origen permitido a cada canal en el despliegue final.
- Formato exacto de la respuesta de `GET /api/auth/csrf`.
- Tiempo de vida del access JWT.
- Politica de logout cuando Redis no esta disponible.
- Semantica exacta de actualizacion de inactividad por request o solo por refresh.
- Nombres definitivos y catalogo completo de codigos de negocio.

## 3. Rutas

| Metodo | Ruta | Prefijo / version | Autenticacion | Cookies | CSRF |
|---|---|---|---|---|---|
| GET | `/health` | Fuera de prefijo y version | Ninguna | Ninguna | No |
| GET | `/health/ready` | Fuera de prefijo y version | Ninguna | Ninguna | No |
| * | `/api/auth/identity/*` | `/api/auth` | Better Auth | Segun Better Auth | Segun Better Auth |
| GET | `/api/auth/csrf` | `/api/auth` | Refresh valido | `cuadre_csrf_pos` o `cuadre_csrf_platform` | No |
| POST | `/api/auth/refresh` | `/api/auth` | Refresh valido | `pos_rt` o `plt_rt` | Si |
| POST | `/api/auth/logout` | `/api/auth` | Refresh valido | `pos_rt` o `plt_rt` | Si |
| * | `/api/v1/*` | `/api/v1` | Bearer JWT + sesion Redis | Ninguna | No |

Reglas de prefijo:

- `setGlobalPrefix('api')`.
- Versionado URI con version por defecto `1`.
- Autenticacion propia con `VERSION_NEUTRAL` para quedar en `/api/auth`.
- Rutas de negocio en `/api/v1`.
- `/health` y `/health/ready` excluidos de prefijo y versionado.
- Better Auth se monta explicitamente bajo `/api/auth/identity`.
- NestJS conserva la propiedad de `/api/auth/refresh` y `/api/auth/logout`.

## 4. Cookies

| Cookie | Uso | Path | HttpOnly | Secure | SameSite | Domain |
|---|---|---|---|---|---|---|
| `pos_rt` | Refresh POS | `/api/auth` | Si | Si en produccion | `Lax` | Omitido, host-only de la API |
| `plt_rt` | Refresh Plataforma | `/api/auth` | Si | Si en produccion | `Strict` | Omitido, host-only de la API |
| `cuadre_csrf_pos` o `cuadre_csrf_platform` | Token CSRF | `/api/auth` | Si | Si en produccion | Segun canal | Omitido, host-only de la API |

Reglas:

- `pos_rt` y `plt_rt` tienen `Max-Age` igual al tiempo restante hasta el
  `expiresAt` absoluto de la sesion. No se usa un TTL fijo de 30 o 7 dias.
- En cada rotacion, la nueva cookie de refresh hereda el `expiresAt` original.
- El servidor sigue validando la inactividad maxima aunque la cookie siga presente.
- La cookie CSRF no necesita ser legible por JavaScript: el token se entrega en
  JSON desde `GET /api/auth/csrf` y Angular lo conserva en memoria.
- `SameSite=Strict` para `plt_rt` asume que Plataforma y API comparten el mismo
  dominio registrable. Si quedan en sitios distintos, debe cambiarse a
  `SameSite=None; Secure` y mantenerse CSRF.
- `SameSite=Lax` para `pos_rt` asume que POS y API son same-site. Si quedan en
  sitios distintos, debe cambiarse a `SameSite=None; Secure` y mantenerse CSRF.
- La cookie de refresh no se envia a `/api/v1` por su `Path=/api/auth`.

## 5. CSRF

Flujo propuesto:

1. Angular solicita `GET /api/auth/csrf` con credenciales.
2. La API valida el refresh y la sesion.
3. La API setea `cuadre_csrf_pos` o `cuadre_csrf_platform` en el host de la API y devuelve el token en JSON.
4. Angular guarda el token en memoria.
5. En `POST /api/auth/refresh` y `POST /api/auth/logout`, Angular envia
   `x-csrf-token`.
6. La API valida origen permitido para el canal, cookie CSRF, header CSRF y
   vinculacion con la sesion.

Respuestas propuestas:

- Token valido: `200` con `{ csrfToken, expiresAt }`.
- Token ausente o invalido: `403` con `code: AUTH_CSRF_INVALID`.
- Origen no permitido: `403` con `code: AUTH_CSRF_INVALID` o un codigo de origen
  especifico pendiente de confirmar.
- Refresh ausente, inactivo o revocado: `401` con el codigo correspondiente.

## 6. Sesion y refresh

Modelo de sesion:

- `sid`: identificador de sesion.
- `tid`: tenant operativo.
- `ch`: canal (`POS` o `PLATFORM`).
- `ver`: version de sesion para revocacion global.
- `expiresAt`: vencimiento absoluto, fijado al crear la sesion.
- `idleExpiresAt`: ultimo acceso permitido por inactividad.
- Familia de refresh con token actual y token anterior para la ventana de gracia.

Claims minimos del access JWT:

- `sub`
- `sid`
- `tid`
- `ch`
- `ver`
- `iat`
- `exp`
- `jti`

Contrato de `POST /api/auth/refresh`:

- Entrada: cookie `pos_rt` o `plt_rt`, header `x-csrf-token`, sin body.
- Exito: `200` con access JWT nuevo y `Set-Cookie` de refresh rotado.
- Respuesta propuesta:
  ```json
  {
    "accessToken": "...",
    "tokenType": "Bearer",
    "expiresIn": 0,
    "session": {
      "expiresAt": "2026-12-04T00:00:00.000Z",
      "idleExpiresAt": "2026-12-04T00:00:00.000Z"
    }
  }
  ```
  `expiresIn` queda pendiente de definir con el TTL del access JWT.
- No se devuelve el refresh token en el body.
- Duplicado dentro de gracia: `409` con
  `code: REFRESH_TOKEN_DUPLICATE_IN_GRACE`, sin `Set-Cookie` y sin access JWT.
- Fuera de gracia o reutilizacion: `401` con
  `code: SESSION_REVOKED` y revocacion de la familia.
- Angular debe compartir un unico refresh en curso y reintentar la solicitud
  protegida cuando termine el refresh original.

Contrato de `POST /api/auth/logout`:

- Entrada: cookie de refresh, header `x-csrf-token`, sin body.
- Exito propuesto: `204`, revocacion de la sesion y limpieza de cookie.
- Debe ser idempotente respecto a una sesion ya revocada.
- El comportamiento con Redis caido queda pendiente de confirmacion.

## 7. Tenant

- El tenant operativo se toma del claim firmado `tid`.
- El `tid` debe coincidir con el tenant de la sesion en Redis.
- Debe comprobarse que la membresia del usuario siga activa.
- Un header de tenant no puede reemplazar ni sobrescribir `tid`.
- Plataforma usa su propio canal y permisos para el acceso global.
- El aislamiento transaccional en PostgreSQL se implementara en un entregable
  posterior, no en este contrato HTTP.

## 8. Formato de errores

Se conserva el formato actual:

```json
{
  "statusCode": 401,
  "code": "SESSION_REVOKED",
  "message": "La sesion fue revocada",
  "details": null,
  "timestamp": "2026-12-04T00:00:00.000Z",
  "path": "/api/v1/ventas"
}
```

Codigos propuestos:

| HTTP | Code | Uso |
|---|---|---|
| 400 | `VALIDATION_ERROR` | DTO invalido |
| 401 | `AUTH_INVALID_CREDENTIALS` | Credenciales invalidas o token invalido |
| 401 | `AUTH_TOKEN_EXPIRED` | Access JWT expirado |
| 401 | `SESSION_REVOKED` | Sesion ausente, inactiva o revocada |
| 401 | `REFRESH_TOKEN_INVALID` | Refresh ausente o no reconocido |
| 403 | `AUTH_CSRF_INVALID` | CSRF ausente, invalido u origen no permitido |
| 403 | `FORBIDDEN_ROLE` | Rol sin permiso |
| 403 | `TENANT_FORBIDDEN` | Acceso a otro tenant |
| 409 | `REFRESH_TOKEN_DUPLICATE_IN_GRACE` | Refresh duplicado dentro de 3 segundos |
| 429 | `RATE_LIMITED` | Limite excedido; incluir `Retry-After` |
| 503 | `REDIS_UNAVAILABLE` | Redis no disponible |
| 503 | `SERVICE_UNAVAILABLE` | Otra dependencia no disponible |

## 9. Health

- `GET /health`: liveness. Responde `200` si el proceso esta vivo. No consulta
  PostgreSQL ni Redis.
- `GET /health/ready`: readiness. Responde `200` solo si PostgreSQL y Redis estan
  disponibles. Si falla una dependencia, responde `503`.
- Ninguna de las dos rutas usa autenticacion, CSRF, prefijo ni versionado.
- Las respuestas no deben exponer credenciales, cadenas de conexion ni detalles
  internos.

## 10. Estado de implementacion del esqueleto

Implementado:

- Prefijo `api` con versionado URI por defecto `1`.
- `/api/v1` para negocio, `/api/auth` neutral y `/health` fuera de prefijo.
- `GET /api/auth/csrf` con cookie host-only y token en JSON.
- `POST /api/auth/logout` con validacion CSRF y limpieza de cookies.
- `GET /health` y `GET /health/ready` estables.
- Constantes de sesion, cookies, canales y gracia de refresh.

Pendiente y representado explicitamente:

- `POST /api/auth/refresh` responde `501` con
  `code: AUTH_REFRESH_NOT_IMPLEMENTED` hasta conectar Redis y la sesion.
- `GET /health/ready` responde `503` con
  `code: SERVICE_UNAVAILABLE` hasta conectar PostgreSQL y Redis.
- Mejor Auth, guards, rotacion real, rate limiting y tenant transaccional no
  estan conectados.

## 11. Fuera de este entregable

- Redis y rate limiting.
- Better Auth real y emision/verificacion JWT.
- Guards globales.
- Rotacion atomica en Redis.
- Contexto transaccional por tenant con TypeORM.
- Limites de body y timeouts por flujo.
- `ResponseInterceptor`, compresion y `persistAuthorization`.
- `ApiKeyGuard` y raw body.

## Selección de canal en el esqueleto HTTP

Las tres rutas `/api/auth/csrf`, `/api/auth/refresh` y `/api/auth/logout`
requieren `x-auth-channel: pos` o `x-auth-channel: platform`. Un valor ausente
o inválido devuelve `400 AUTH_CHANNEL_INVALID`. Este header selecciona el
flujo. Cuando exista una sesión, su canal será validado contra el flujo.

POS usa `pos_rt` y `cuadre_csrf_pos` con `SameSite=Lax`. Plataforma usa
`plt_rt` y `cuadre_csrf_platform` con `SameSite=Strict`. Todas las cookies
conservan `Path=/api/auth`. CSRF devuelve el token en JSON con
`Cache-Control: no-store`. Refresh valida el token CSRF del canal antes
de consumir su límite. Logout provisional solo limpia las cookies del
canal solicitado. La revocación por `sid` sigue pendiente.
