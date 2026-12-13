import { apiGet, apiPost } from '../../../services/apiClient';
import { createInwardInventory, lookupProductsByCodes } from './inventoryService';

jest.mock('../../../services/apiClient', () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
  apiPatch: jest.fn(),
}));

describe('lookupProductsByCodes', () => {
  it('uses the paginated lookup when the bulk endpoint is unavailable', async () => {
    apiPost.mockRejectedValueOnce(Object.assign(new Error('HTTP 405'), { status: 405 }));
    apiGet
      .mockResolvedValueOnce({
        success: true,
        data: { items: Array.from({ length: 500 }, (_, index) => ({ productCode: `SKU-${index}` })) },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { items: [{ productCode: 'SKU-500', productName: 'Product 500' }] },
      });

    await expect(lookupProductsByCodes(['SKU-500'])).resolves.toEqual({
      success: true,
      message: 'Products retrieved through paginated lookup.',
      data: [
        ...Array.from({ length: 500 }, (_, index) => ({ productCode: `SKU-${index}` })),
        { productCode: 'SKU-500', productName: 'Product 500' },
      ],
    });
    expect(apiGet).toHaveBeenNthCalledWith(
      1,
      '/api/Products/lookup?pageNumber=1&pageSize=500'
    );
    expect(apiGet).toHaveBeenNthCalledWith(
      2,
      '/api/Products/lookup?pageNumber=2&pageSize=500'
    );
  });

  it('does not use the fallback for other API errors', async () => {
    apiPost.mockRejectedValueOnce(Object.assign(new Error('HTTP 500'), { status: 500 }));

    await expect(lookupProductsByCodes(['SKU-1'])).rejects.toThrow('HTTP 500');
    expect(apiGet).not.toHaveBeenCalled();
  });
});

describe('createInwardInventory', () => {
  it('allows up to five minutes for a large stock import request', async () => {
    const payload = { items: [{ productCode: 'SKU-1' }] };
    apiPost.mockResolvedValueOnce({ success: true });

    await expect(createInwardInventory(payload)).resolves.toEqual({ success: true });

    expect(apiPost).toHaveBeenCalledWith(
      expect.any(String),
      payload,
      { timeout: 300000 }
    );
  });
});
