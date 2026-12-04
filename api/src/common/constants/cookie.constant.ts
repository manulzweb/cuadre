// src/common/constants/cookie.constant.ts

export const POS_REFRESH_COOKIE = 'pos_rt';
export const PLATFORM_REFRESH_COOKIE = 'plt_rt';
export const REFRESH_COOKIES = [
  POS_REFRESH_COOKIE,
  PLATFORM_REFRESH_COOKIE,
] as const;

export const CSRF_COOKIE_NAME = 'cuadre_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export const AUTH_COOKIE_PATH = '/api/auth';

export const ACCESS_TOKEN_COOKIE = 'riwi_access_token';
export const REFRESH_TOKEN_COOKIE = 'riwi_refresh_token';
