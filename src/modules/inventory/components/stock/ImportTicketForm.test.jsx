import { fireEvent, render, screen } from '@testing-library/react';
import { ImportTicketForm } from './ImportTicketForm';

describe('ImportTicketForm', () => {
  it('requires a supplier before enabling purchase ticket completion', () => {
    const onSubmit = jest.fn();
    render(
      <ImportTicketForm
        inwardType={1}
        onChangeInwardType={jest.fn()}
        selectedSupplier={null}
        onSelectSupplier={jest.fn()}
        totals={{ totalLines: 1, totalQuantity: 1, totalAmount: 100 }}
        status={{ type: 'info', message: 'Ready' }}
        isSubmitting={false}
        onSubmit={onSubmit}
        formatCurrency={() => '100 đ'}
      />
    );

    const completeButton = screen.getByRole('button', { name: /hoàn tất & cộng kho/i });

    expect(completeButton.disabled).toBe(true);
    expect(screen.getByText(/chọn nhà cung cấp để hoàn tất phiếu nhập mua/i)).toBeTruthy();
    fireEvent.click(completeButton);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('allows customer-return tickets without a supplier', () => {
    render(
      <ImportTicketForm
        inwardType={2}
        onChangeInwardType={jest.fn()}
        selectedSupplier={null}
        onSelectSupplier={jest.fn()}
        totals={{ totalLines: 1, totalQuantity: 1, totalAmount: 100 }}
        status={{ type: 'info', message: 'Ready' }}
        isSubmitting={false}
        onSubmit={jest.fn()}
        formatCurrency={() => '100 đ'}
      />
    );

    expect(screen.getByRole('button', { name: /hoàn tất & cộng kho/i }).disabled).toBe(false);
    expect(screen.queryByText(/chọn nhà cung cấp để hoàn tất phiếu nhập mua/i)).toBeNull();
  });
});
