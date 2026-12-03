import { render, screen } from '@testing-library/react';
import PosCartPanel from './PosCartPanel';

const cartItem = {
  id: 'p1-thung',
  name: 'Sản phẩm A',
  image: '',
  quantity: 2,
  price: 100000,
  stock: 24, // tồn theo đơn vị cơ bản
  maxQty: 3, // tồn theo đơn vị đang bán (thùng)
  convertValue: 8,
  selectedUnit: 'thùng',
  displayUnit: 'thùng (×8)',
  baseUnit: 'cái',
};

const panel = (overrides = {}) => (
  <PosCartPanel
    cart={[cartItem]}
    subtotal={200000}
    total={200000}
    onClearCart={() => {}}
    onPay={() => {}}
    onSaveDraft={() => {}}
    onPreviewInvoice={() => {}}
    onQtyChange={() => {}}
    onRemoveItem={() => {}}
    payMethod="Tiền mặt"
    onPayMethodChange={() => {}}
    isSplitPay={false}
    onToggleSplitPay={() => {}}
    embedded
    {...overrides}
  />
);

const renderPanel = (overrides = {}) => render(panel(overrides));

describe('POS cart row', () => {
  it('has no per-item discount input next to the quantity buttons', () => {
    renderPanel();

    expect(screen.queryByText('Chiết khấu (%)')).toBeNull();
    expect(screen.getAllByRole('spinbutton')).toHaveLength(1); // chỉ còn ô số lượng
  });

  it('shows quantity, stock and unit under the product name', () => {
    renderPanel();

    expect(screen.getByText('2/3 thùng')).toBeTruthy();
  });

  it('shows the unit price next to the unit', () => {
    renderPanel();

    expect(screen.getByText('100.000đ/thùng')).toBeTruthy();
  });

  it('recomputes the line total when the quantity changes', () => {
    const { rerender } = renderPanel();

    expect(screen.getByDisplayValue('200.000')).toBeTruthy();

    rerender(panel({ cart: [{ ...cartItem, quantity: 3 }] }));

    expect(screen.getByDisplayValue('300.000')).toBeTruthy();
  });

  it('keeps the label in sync when the quantity grows', () => {
    renderPanel({ cart: [{ ...cartItem, quantity: 3 }] });

    expect(screen.getByRole('spinbutton').value).toBe('3');
    expect(screen.getByText('3/3 thùng')).toBeTruthy();
  });

  it('places the quantity stepper above "Thành tiền"', () => {
    renderPanel();

    const increaseButton = screen.getByRole('button', { name: '+' });
    const totalLabel = screen.getByText('Thành tiền');

    expect(
      increaseButton.compareDocumentPosition(totalLabel) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('caps the increase button at the stock of the selected unit', () => {
    renderPanel({ cart: [{ ...cartItem, quantity: 3 }] });

    expect(screen.getByRole('button', { name: '+' }).disabled).toBe(true);
  });
});
