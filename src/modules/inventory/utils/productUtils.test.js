import { createProductPayload } from './productUtils';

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

  it('keeps the parent unit in convertFrom so POS shows the configured formula', () => {
    const payload = createProductPayload(
      form([
        { name: 'kg', convertValue: 10, convertFrom: 'lang', rate: 10, price: 0, directSale: true },
        { name: 'tui', convertValue: 15, convertFrom: 'kg', rate: 150, price: 0, directSale: true },
      ])
    );

    expect(payload.conversionUnits.map((u) => [u.name, u.convertFrom])).toEqual([
      ['kg', 'lang'],
      ['tui', 'kg'],
    ]);
  });
});
