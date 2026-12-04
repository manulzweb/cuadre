# API Operations Specification

## Requirements

- Every HTTP response exposes `x-request-id`; a valid client value is propagated.
- Logs are one JSON object per line and never include request bodies, cookies,
  authorization headers or unredacted connection credentials.
- Production accepts only configured exact CORS origins and credentials.
- `trust proxy` is a non-negative hop count or an explicit list of trusted
  addresses/subnets; wildcard trust is rejected.
- Normal JSON is limited independently from forms and raw webhook payloads.
- Raw webhook payloads are available as a `Buffer` only below the configured
  webhook route so a provider signature can be verified before parsing.
- `/health` is process liveness. `/health/ready` requires PostgreSQL and Redis.
- Redis-backed limits use atomic `INCR` and expiry, return `429 RATE_LIMITED`,
  publish `Retry-After`, and fail closed with `503 REDIS_UNAVAILABLE`.
- Redis rate-limit keys contain hashes, never raw IPs, emails, tokens or API keys.
- Swagger is unavailable in production and uses Bearer plus documented headers
  outside production.
- Graceful shutdown responds to Nest-supported process termination signals.

## Error Contract

Errors preserve `statusCode`, `code`, `message`, `details`, `timestamp`, `path`
and add `requestId`. Query strings are omitted from `path`. Malformed JSON is
`400 INVALID_JSON`; an oversized body is `413 PAYLOAD_TOO_LARGE`.

## Acceptance Criteria

- Invalid production CORS or proxy configuration prevents startup.
- Production cannot start with `DB_SYNCHRONIZE=true`.
- A private route over its limit includes `Retry-After` and returns 429.
- An unavailable Redis makes protected business traffic return 503.
- Readiness reports down without exposing connection details.
- A webhook controller can verify the exact raw bytes received.
- The TypeScript build succeeds after a second manual review.
