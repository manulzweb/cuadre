import { BadRequestException } from '@nestjs/common';

export const asCents = (value: string | number, field = 'amount'): number => {
  const normalized = typeof value === 'number' ? value.toFixed(2) : value;
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new BadRequestException({ code: 'INVALID_MONEY', message: `${field} debe tener máximo dos decimales` });
  }
  const [whole, fraction = ''] = normalized.split('.');
  const sign = whole.startsWith('-') ? -1 : 1;
  const absoluteWhole = whole.replace('-', '');
  const cents = Number(absoluteWhole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new BadRequestException({ code: 'INVALID_MONEY', message: `${field} fuera de rango` });
  return sign * cents;
};

export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

