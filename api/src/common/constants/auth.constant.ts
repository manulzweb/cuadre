// src/common/constants/auth.constant.ts

export const AUTH_CHANNEL_POS = 'POS';
export const AUTH_CHANNEL_PLATFORM = 'PLATFORM';

export const POS_SESSION_ABSOLUTE_TTL_MS = 24 * 60 * 60 * 1000;
export const PLATFORM_SESSION_ABSOLUTE_TTL_MS = 12 * 60 * 60 * 1000;

export const POS_SESSION_IDLE_TTL_MS = 8 * 60 * 60 * 1000;
export const PLATFORM_SESSION_IDLE_TTL_MS = 2 * 60 * 60 * 1000;

export const REFRESH_DUPLICATE_GRACE_MS = 3 * 1000;
export const CSRF_TOKEN_TTL_MS = 15 * 60 * 1000;
