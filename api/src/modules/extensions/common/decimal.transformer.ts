import type { ValueTransformer } from 'typeorm';

/** PostgreSQL numeric is kept as string to avoid IEEE-754 corruption of money. */
export const decimalStringTransformer: ValueTransformer = {
  from: (value: string | null): string | null => value,
  to: (value: string | number | null): string | null =>
    value === null ? null : String(value),
};
