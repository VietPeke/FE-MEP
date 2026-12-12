import { fireEvent, render, screen, within } from '@testing-library/react';
import { ProductTable } from './ProductTable';

test('disables the sale toggle for a product without a positive sale price', () => {
  const onToggleStatus = jest.fn();
  render(
    <ProductTable
      rows={[
        {
          id: 'unpriced',
          productCode: 'UNPRICED',
          productName: 'Chưa có giá',
          salePrice: 0,
          isActive: true,
          productStatus: 'active',
        },
      ]}
      onToggleStatus={onToggleStatus}
    />
  );

  const row = screen.getByRole('row', { name: /UNPRICED/ });
  const checkboxes = within(row).getAllByRole('checkbox');
  const saleToggle = checkboxes[1];

  expect(saleToggle.disabled).toBe(true);
  expect(saleToggle.checked).toBe(false);
  fireEvent.click(saleToggle);
  expect(onToggleStatus).not.toHaveBeenCalled();
});
