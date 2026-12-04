import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContextValue {
  requestId: string;
}

/** Request-scoped metadata available without passing Express through domains. */
export const requestContext = new AsyncLocalStorage<RequestContextValue>();

export const currentRequestId = (): string | undefined =>
  requestContext.getStore()?.requestId;
