import { fireEvent, render, waitFor } from '@testing-library/react';
import { ImportItemsTable } from './ImportItemsTable';
import { lookupProductsByCodes } from '../../services/inventoryService';
import { parseImportExcelFile } from '../../utils/excelTemplate';

jest.mock('./ProductSearchInput', () => ({ ProductSearchInput: () => null }));
jest.mock('../../../../shared/components/Button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));
jest.mock('../../../../shared/components/IconButton', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../../shared/components/Table', () => ({ Table: () => null }));
jest.mock('../../services/inventoryService', () => ({
  lookupProductsByCodes: jest.fn(),
}));
jest.mock('../../utils/excelTemplate', () => ({
  downloadExcelTemplate: jest.fn(),
  parseImportExcelFile: jest.fn(),
}));

describe('ImportItemsTable', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('resolves imported product codes beyond the initially loaded lookup page', async () => {
    const matchedProduct = {
      branchProductId: 'branch-product-501',
      productId: 'product-501',
      productCode: 'SKU-501',
      productName: 'Product 501',
      unitName: 'Cái',
    };
    const onImportRows = jest.fn();
    parseImportExcelFile.mockResolvedValue({
      success: true,
      data: [{
        productCode: 'SKU-501',
        productName: 'Product 501',
        unitName: 'Cái',
        quantity: 1,
        costPrice: 100,
      }],
    });
    lookupProductsByCodes.mockResolvedValue({ success: true, data: [matchedProduct] });

    const { container, queryByText } = render(
      <ImportItemsTable
        products={Array.from({ length: 500 }, (_, index) => ({
          productCode: `SKU-${index + 1}`,
          productName: `Product ${index + 1}`,
        }))}
        onImportRows={onImportRows}
      />
    );

    fireEvent.change(container.querySelector('#excel-upload'), {
      target: { files: [new File(['workbook'], 'stock.xlsx')] },
    });

    await waitFor(() => expect(onImportRows).toHaveBeenCalled());

    expect(lookupProductsByCodes).toHaveBeenCalledWith(['sku-501']);
    expect(onImportRows).toHaveBeenCalledWith([
      expect.objectContaining({ matchedProduct, productCode: 'SKU-501' }),
    ]);
    expect(queryByText(/mã chưa có trong hệ thống/i)).toBeNull();
  });

  it('does not import rows when the server lookup fails', async () => {
    const onImportRows = jest.fn();
    parseImportExcelFile.mockResolvedValue({
      success: true,
      data: [{ productCode: 'SKU-501', productName: 'Product 501', quantity: 1 }],
    });
    lookupProductsByCodes.mockRejectedValue(new Error('Server unavailable'));

    const { container, findByText } = render(
      <ImportItemsTable products={[]} onImportRows={onImportRows} />
    );

    fireEvent.change(container.querySelector('#excel-upload'), {
      target: { files: [new File(['workbook'], 'stock.xlsx')] },
    });

    expect(await findByText(/Không thể đối chiếu mã hàng với danh mục: Server unavailable/i)).toBeTruthy();
    expect(onImportRows).not.toHaveBeenCalled();
  });
});
