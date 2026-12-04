import { BadRequestException } from '@nestjs/common';

export const parseScaled = (
  value: string,
  scale: number,
  field: string,
): bigint => {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match || (match[2]?.length ?? 0) > scale) {
    throw new BadRequestException({
      code: 'INVALID_DECIMAL',
      message: `${field} tiene un formato o escala inválida`,
    });
  }
  return (
    BigInt(match[1]) * 10n ** BigInt(scale) +
    BigInt((match[2] ?? '').padEnd(scale, '0'))
  );
};

export const formatScaled = (value: bigint, scale: number): string => {
  const divisor = 10n ** BigInt(scale);
  return `${value / divisor}.${(value % divisor).toString().padStart(scale, '0')}`;
};

export const calculateLine = (
  quantity: string,
  unitPrice: string,
  discountAmount: string,
  taxRate: string,
): { subtotal: bigint; discount: bigint; tax: bigint; total: bigint } => {
  const milli = parseScaled(quantity, 3, 'quantity');
  const unitCents = parseScaled(unitPrice, 2, 'unitPrice');
  const discount = parseScaled(discountAmount, 2, 'discountAmount');
  const rate = parseScaled(taxRate, 4, 'taxRate');
  if (milli <= 0n) {
    throw new BadRequestException({
      code: 'INVALID_QUANTITY',
      message: 'La cantidad debe ser mayor que cero',
    });
  }
  const subtotal = (unitCents * milli + 500n) / 1000n;
  if (discount > subtotal) {
    throw new BadRequestException({
      code: 'DISCOUNT_EXCEEDS_LINE',
      message: 'El descuento supera el valor de la línea',
    });
  }
  const net = subtotal - discount;
  const tax = (net * rate + 500000n) / 1000000n;
  return { subtotal, discount, tax, total: net + tax };
};
