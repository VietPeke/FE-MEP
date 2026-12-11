import { render, screen } from '@testing-library/react';
import UnitSelector from './UnitSelector';

const product = {
  id: 'p1',
  name: 'Đinh vít',
  baseUnit: 'lạng',
  unit: 'lạng',
  price: 2000,
  availableStock: 9844,
  directSale: true,
  conversionUnits: [
    { unitName: 'Kg', convertValue: 10, price: 20000 },
    { unitName: 'tui', convertValue: 100, price: 200000 },
  ],
};

test('dòng quy đổi hiện theo đơn vị liền kề thay vì đơn vị cơ bản', () => {
  render(<UnitSelector isOpen onClose={() => {}} product={product} onSelect={() => {}} />);
  // tui (100) chia hết Kg (10) → 1 tui = 10 Kg
  expect(screen.getByText('= 10 Kg')).toBeTruthy();
  // Kg không có đơn vị liền kề → giữ đơn vị cơ bản
  expect(screen.getByText('= 10 lạng')).toBeTruthy();
  expect(screen.queryByText('= 100 lạng')).toBeNull();
});
