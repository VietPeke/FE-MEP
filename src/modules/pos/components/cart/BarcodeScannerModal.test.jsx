import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useBarcodeScanner } from '../../../../shared/hooks/useBarcodeScanner';
import BarcodeScannerModal from './BarcodeScannerModal';

jest.mock('../../../../shared/hooks/useBarcodeScanner', () => ({
  useBarcodeScanner: jest.fn(),
}));

const scanner = (overrides = {}) => ({
  isScanning: false,
  hasCameraPermission: null,
  cameraError: null,
  scannedResult: null,
  startScanning: jest.fn(),
  stopScanning: jest.fn().mockResolvedValue(undefined),
  clearResult: jest.fn(),
  ...overrides,
});

const openModal = (state, props = {}) => {
  useBarcodeScanner.mockReturnValue(state);
  return render(
    <BarcodeScannerModal isOpen onClose={jest.fn()} onScanComplete={jest.fn()} {...props} />
  );
};

describe('BarcodeScannerModal', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the camera from the footer action', () => {
    const state = scanner();
    openModal(state);

    fireEvent.click(screen.getByRole('button', { name: /Mở camera/ }));

    expect(state.startScanning).toHaveBeenCalledWith('scanner-container');
  });

  it('shows a stop action while scanning', () => {
    const state = scanner({ isScanning: true });
    openModal(state);

    expect(screen.queryByRole('button', { name: /Mở camera/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Dừng quét/ }));

    expect(state.stopScanning).toHaveBeenCalled();
  });

  it('shows the camera error and keeps the modal usable', () => {
    const state = scanner({ cameraError: 'Không tìm thấy camera trên thiết bị này.' });
    openModal(state);

    expect(screen.getByText('Lỗi camera')).toBeTruthy();
    expect(screen.getByText('Không tìm thấy camera trên thiết bị này.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Đóng/ })).toBeTruthy();
  });

  it('returns the scanned code and closes', async () => {
    const state = scanner({ scannedResult: '8935001100017' });
    const onScanComplete = jest.fn();
    const onClose = jest.fn();
    openModal(state, { onScanComplete, onClose });

    expect(screen.getByText('Quét thành công!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sử dụng mã này/ }));

    expect(onScanComplete).toHaveBeenCalledWith('8935001100017');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('closes and releases the camera with the secondary action', async () => {
    const state = scanner();
    const onClose = jest.fn();
    openModal(state, { onClose });

    fireEvent.click(screen.getByRole('button', { name: /Đóng/ }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(state.stopScanning).toHaveBeenCalled();
    expect(state.clearResult).toHaveBeenCalled();
  });
});
