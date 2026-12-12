export const normalizeProductCode = (code) => String(code ?? '').trim().toLowerCase();

export const createProductIndexes = (products) => {
  const byCode = new Map();
  const byName = new Map();

  for (const product of products) {
    const code = normalizeProductCode(product.productCode);
    const name = product.productName?.trim().toLowerCase();

    if (code && !byCode.has(code)) byCode.set(code, product);
    if (name && !byName.has(name)) byName.set(name, product);
  }

  return { byCode, byName };
};

const getItemKey = (item) =>
  item?.branchProductId || item?.productId || item?.productCode || item?.id || '';

export const mergeImportedRows = (
  current,
  rows,
  { markNewProducts = false, replaceExisting = false } = {}
) => {
  const updated = replaceExisting ? [] : [...current];
  const indexByKey = new Map();
  const indexByProductCode = new Map();
  const importedQuantities = new Map();

  updated.forEach((item, index) => {
    const key = getItemKey(item);
    if (key && !indexByKey.has(key)) indexByKey.set(key, index);
    const productCode = normalizeProductCode(item.productCode);
    if (productCode && !indexByProductCode.has(productCode)) {
      indexByProductCode.set(productCode, index);
    }
  });

  for (const row of rows) {
    if (!row) continue;

    const matched = row.matchedProduct;
    const productCode = normalizeProductCode(row.productCode);
    const key = matched
      ? getItemKey(matched)
      : productCode || `new-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const rowQuantity = Number(row.quantity || 0);
    const quantity = importedQuantities.has(key)
      ? importedQuantities.get(key) + rowQuantity
      : rowQuantity;
    importedQuantities.set(key, quantity);
    const costPrice = Number(row.costPrice || 0);
    const existingIndex = indexByKey.get(key) ?? indexByProductCode.get(productCode);

    if (existingIndex !== undefined) {
      indexByKey.set(key, existingIndex);
      updated[existingIndex] = { ...updated[existingIndex], quantity, costPrice };
      continue;
    }

    const item = matched
      ? { ...matched, id: key, quantity, costPrice }
      : {
          id: row.productCode || key,
          ...(markNewProducts ? { _isNew: true } : {}),
          productCode: row.productCode || '',
          productName: row.productName || '',
          unitName: row.unitName || row.unit || '',
          unit: row.unitName || row.unit || '',
          quantity,
          costPrice,
        };

    indexByKey.set(key, updated.length);
    if (productCode) indexByProductCode.set(productCode, updated.length);
    updated.push(item);
  }

  return updated;
};
