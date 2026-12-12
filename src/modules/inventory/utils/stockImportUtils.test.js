import { createProductIndexes, mergeImportedRows } from './stockImportUtils';

describe('createProductIndexes', () => {
  it('finds products by normalized code and name while keeping the first duplicate', () => {
    const first = { productCode: 'SP-01', productName: '  Thép tấm ' };
    const duplicate = { productCode: 'SP-01', productName: 'Thép khác' };

    const indexes = createProductIndexes([first, duplicate]);

    expect(indexes.byCode.get('sp-01')).toBe(first);
    expect(indexes.byName.get('thép tấm')).toBe(first);
  });

  it('normalizes numeric codes and surrounding whitespace', () => {
    const numericProduct = { productCode: 5423, productName: 'Sản phẩm số' };
    const spacedProduct = { productCode: ' SP-01 ', productName: 'Sản phẩm' };

    const indexes = createProductIndexes([numericProduct, spacedProduct]);

    expect(indexes.byCode.get('5423')).toBe(numericProduct);
    expect(indexes.byCode.get('sp-01')).toBe(spacedProduct);
  });
});

describe('mergeImportedRows', () => {
  it('merges imported rows by item key without scanning the growing result', () => {
    const current = [
      {
        id: 'existing',
        branchProductId: 'branch-existing',
        productCode: 'EXISTING',
        quantity: 1,
        costPrice: 10,
      },
    ];
    const rows = [
      {
        productCode: 'NEW',
        productName: 'New product',
        quantity: 2,
        costPrice: 20,
      },
      {
        matchedProduct: { productId: 'existing', productCode: 'EXISTING' },
        productCode: 'EXISTING',
        quantity: 3,
        costPrice: 30,
      },
    ];

    const result = mergeImportedRows(current, rows);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: 'existing', quantity: 3, costPrice: 30 });
    expect(result[1]).toMatchObject({ id: 'NEW', productCode: 'NEW', quantity: 2 });
    expect(current[0]).toMatchObject({ quantity: 1, costPrice: 10 });
  });

  it('marks unknown products as new in the ticket modal', () => {
    const [item] = mergeImportedRows(
      [],
      [{ productCode: 'NEW', productName: 'New product', quantity: 1, costPrice: 0 }],
      { markNewProducts: true }
    );

    expect(item._isNew).toBe(true);
  });

  it('merges case and whitespace variants of an imported product code', () => {
    const result = mergeImportedRows([], [
      { productCode: 'SP-01', productName: 'Product', quantity: 2, costPrice: 10 },
      { productCode: ' sp-01 ', productName: 'Product', quantity: 3, costPrice: 10 },
    ]);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ productCode: 'SP-01', quantity: 5, costPrice: 10 });
  });

  it('replaces previously imported rows when importing a new workbook', () => {
    const result = mergeImportedRows(
      [{ id: 'OLD', productCode: 'OLD', productName: 'Old product', quantity: 10 }],
      [{ productCode: 'NEW', productName: 'New product', quantity: 1, costPrice: 20 }],
      { replaceExisting: true }
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ productCode: 'NEW', productName: 'New product' });
  });

  it('keeps all 5,422 distinct rows from the reported workbook', () => {
    const rows = Array.from({ length: 5422 }, (_, index) => ({
      productCode: `SKU-${index + 1}`,
      productName: `Product ${index + 1}`,
      quantity: 1,
      costPrice: 1000,
    }));

    expect(mergeImportedRows([], rows)).toHaveLength(5422);
  });
});
