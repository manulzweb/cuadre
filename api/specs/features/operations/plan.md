# API Operations Implementation Plan

## Components

- `configureBodyParsing`
- `configureObservability`
- `configureSecurity`
- `JsonLogger`
- `RequestObservabilityMiddleware`
- `HttpExceptionFilter`
- `PrivateRateLimitGuard`
- `RateLimitService`
- `HealthController` / `HealthService`
- Node HTTP server timeout configuration
- Swagger bootstrap

## Implementation Steps

1. Install correlation IDs before security and parsing middleware.
2. Disable Nest's implicit body parser and install explicit size-limited parsers.
3. Preserve raw JSON only under the webhook route before installing the JSON parser.
4. Validate trusted proxies and exact CORS origins.
5. Attach or generate a correlation ID and expose it in responses and error envelopes.
6. Emit structured JSON logs without headers, cookies, bodies or credentials.
7. Apply a Redis-backed coarse limit to `/api/v1/*` before business execution.
8. Preserve the per-flow login and refresh limits in their domain controllers.
9. Report liveness independently and readiness from PostgreSQL and Redis.
10. Configure request, header and keep-alive timeouts on the Node HTTP server.
11. Enable shutdown hooks and keep production Swagger disabled.
12. Validate production configuration and forbid schema synchronization.
13. Re-read the bootstrap and failure paths and compile the project.

## Integration Note

`ResponseInterceptor` remains intentionally inactive. Enabling it would silently
change established auth and health response contracts. A global success envelope
may only be enabled in a separately versioned API contract.
