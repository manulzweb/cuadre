// src/config/throttle.ts
/** Throttle window in milliseconds. */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/** Reads a positive number from the environment, else returns the fallback. */
const fromEnv = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Max login attempts per window per IP and account; default 5. */
export const loginLimit = () => fromEnv('THROTTLE_LOGIN_LIMIT', 5);
/** Max refresh attempts per window per token/session and IP; default 20. */
export const refreshLimit = () => fromEnv('THROTTLE_REFRESH_LIMIT', 20);
/** Max private requests per window per user/session; default 120. */
export const privateLimit = () => fromEnv('THROTTLE_PRIVATE_LIMIT', 120);

/** Backwards-compatible alias for the old global limit. */
export const globalLimit = privateLimit;
