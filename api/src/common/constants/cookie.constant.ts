// src/common/constants/cookie.constant.ts

export const POS_REFRESH_COOKIE = 'pos_rt';
export const PLATFORM_REFRESH_COOKIE = 'plt_rt';
export const AUTH_CHANNEL_HEADER = 'x-auth-channel';

export const AUTH_CHANNEL_COOKIES = {
  pos: { refresh: POS_REFRESH_COOKIE, csrf: 'cuadre_csrf_pos', sameSite: 'lax' },
  platform: {
    refresh: PLATFORM_REFRESH_COOKIE,
    csrf: 'cuadre_csrf_platform',
    sameSite: 'strict',
  },
} as const;

export type AuthChannel = keyof typeof AUTH_CHANNEL_COOKIES;

export const CSRF_HEADER_NAME = 'x-csrf-token';

export const AUTH_COOKIE_PATH = '/api/auth';

export const ACCESS_TOKEN_COOKIE = 'riwi_access_token';
export const REFRESH_TOKEN_COOKIE = 'riwi_refresh_token';
