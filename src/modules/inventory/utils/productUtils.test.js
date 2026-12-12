import { createProductPayload, isProductActive } from './productUtils';

const form = (conversionUnits) => ({
  name: 'Bột mì',
  baseUnit: { name: 'cái', price: 1000 },
  conversionUnits,
});

describe('conversion unit payload', () => {
  it('keeps the factor for units converted from the base unit', () => {
    const payload = createProductPayload(
      form([{ name: 'bịch', rate: 3, convertFrom: 'cái', price: 0, directSale: true }])
    );

    expect(payload.conversionUnits[0].rate).toBe(3);
  });

  test('treats a product without a positive sale price as inactive', () => {
    expect(isProductActive({ productStatus: 'active', salePrice: 0 })).toBe(false);
    expect(isProductActive({ productStatus: 'active' })).toBe(false);
    expect(isProductActive({ productStatus: 'active', salePrice: 100 })).toBe(true);
  });

  it('flattens a chained conversion (thùng -> bịch -> cái) onto the base unit', () => {
    const payload = createProductPayload(
      form([
        { name: 'bịch', rate: 3, convertFrom: 'cái', price: 0, directSale: true },
        { name: 'thùng', rate: 4, convertFrom: 'bịch', price: 0, directSale: true },
      ])
    );

    expect(payload.conversionUnits.map((u) => [u.name, u.rate])).toEqual([
      ['bịch', 3],
      ['thùng', 12],
    ]);
  });
});
