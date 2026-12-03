import { render, screen, within } from '@testing-library/react';
import PaymentModal from './PaymentModal';

const cart = { cart: [], subtotal: 220000, paymentMethod: 'Kết hợp' };

const renderModal = (payLines, paymentMethod = 'Kết hợp') =>
  render(
    <PaymentModal
      isOpen
      onClose={() => {}}
      cart={{ ...cart, paymentMethod }}
      selectedCustomer={null}
      payLines={payLines}
      totalPaid={0}
      remaining={220000}
      isPaymentValid={false}
      paying={false}
      onProcessPayment={() => {}}
      onAddLine={() => {}}
      onRemoveLine={() => {}}
      onLineChange={() => {}}
      onQuickFill={() => {}}
    />
  );

describe('PaymentModal payment lines', () => {
  it('disables a method already used by another line', () => {
    renderModal([
      { id: 1, method: 'Cash', amount: 100000 },
      { id: 2, method: 'Transfer', amount: 120000 },
    ]);

    const selects = screen.getAllByRole('combobox');

    expect(within(selects[0]).getByRole('option', { name: /Chuyển khoản/ }).disabled).toBe(true);
    expect(within(selects[0]).getByRole('option', { name: /Tiền mặt/ }).disabled).toBe(false);
    expect(within(selects[1]).getByRole('option', { name: /Tiền mặt/ }).disabled).toBe(true);
  });

  it('keeps every method available while only one line exists', () => {
    renderModal([{ id: 1, method: 'Cash', amount: 0 }], 'Tiền mặt');

    expect(screen.queryByRole('combobox')).toBeNull(); // 1 dòng → chỉ hiện nhãn, không có select
  });
});
