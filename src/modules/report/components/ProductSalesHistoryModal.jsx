import { useEffect, useState } from 'react';
import { Modal } from '../../../shared/components/Modal';
import { Table } from '../../../shared/components/Table';
import { formatCurrency } from '../../../shared/utils/formatCurrency';
import { getProductSalesHistory } from '../services/reportService';

const fmtDate = (v) => (v ? new Date(v).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '-');

const SALES_HISTORY_COLUMNS = [
  { key: 'soldAt', header: 'Thời điểm', width: '150px', render: (v) => fmtDate(v) },
  {
    key: 'invoiceCode',
    header: 'Mã HĐ',
    width: '130px',
    render: (v, row) => v || `#${String(row.invoiceId).slice(0, 8)}`,
  },
  { key: 'customerName', header: 'Khách', render: (v) => v || 'Khách lẻ' },
  { key: 'soldBy', header: 'Người bán', render: (v) => v || '-' },
  {
    key: 'quantity',
    header: 'SL bán',
    align: 'right',
    render: (v, row) => (
      <span className="font-medium">
        {v} {row.unit || ''}
        {row.convertValue && row.convertValue !== 1 ? (
          <span className="ml-1 text-xs text-slate-400">(×{row.convertValue})</span>
        ) : null}
      </span>
    ),
  },
  { key: 'sellPrice', header: 'Đơn giá bán', align: 'right', render: (v) => formatCurrency(v) },
  {
    key: 'lineTotal',
    header: 'Thành tiền',
    align: 'right',
    render: (v) => <span className="font-medium text-blue-600">{formatCurrency(v)}</span>,
  },
  { key: 'costPrice', header: 'Giá vốn/ĐVCB', align: 'right', render: (v) => formatCurrency(v) },
  {
    key: 'lineCost',
    header: 'Chi phí vốn',
    align: 'right',
    render: (v) => <span className="text-rose-600">{formatCurrency(v)}</span>,
  },
];

/**
 * ProductSalesHistoryModal — bấm vào dòng sản phẩm trong "Lợi nhuận theo sản phẩm"
 * để xem các đơn đã mua sản phẩm đó: số lượng, giá bán, giá vốn.
 */
export const ProductSalesHistoryModal = ({ isOpen, onClose, productId, productName, fromDate, toDate }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!isOpen || !productId) return;
    let active = true;
    setLoading(true);
    setError(null);
    getProductSalesHistory(productId, { fromDate, toDate })
      .then((res) => {
        if (!active) return;
        if (res?.success) setData(res.data);
        else setError(res?.message || 'Không lấy được dữ liệu');
      })
      .catch((err) => active && setError(err?.data?.message || err?.message || 'Lỗi kết nối API'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [isOpen, productId, fromDate, toDate]);

  const periodText =
    fromDate || toDate
      ? `${fromDate ? new Date(fromDate).toLocaleDateString('vi-VN') : '...'} → ${toDate ? new Date(toDate).toLocaleDateString('vi-VN') : '...'}`
      : 'toàn bộ thời gian';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Lịch sử bán — ${productName || ''}`}
      size="7xl"
    >
      <p className="mb-3 text-xs text-slate-500 dark:text-[#999999]">
        Các đơn đã bán sản phẩm này ({periodText}), tối đa 500 gần nhất.
      </p>
      {error ? (
        <p className="py-8 text-center text-sm text-rose-600">{error}</p>
      ) : (
        <>
          <Table columns={SALES_HISTORY_COLUMNS} data={data?.items || []} loading={loading} emptyMessage="Chưa có đơn bán sản phẩm này trong kỳ" />
          {data && data.items?.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-end gap-6 rounded-lg bg-slate-50 px-4 py-2.5 text-sm dark:bg-[#1a1a1a]">
              <span className="text-slate-600 dark:text-[#b3b3b3]">
                Tổng SL (ĐV cơ bản): <b>{data.totalQuantity}</b>
              </span>
              <span className="text-slate-600 dark:text-[#b3b3b3]">
                Tổng doanh thu: <b className="text-blue-600">{formatCurrency(data.totalRevenue)}</b>
              </span>
              <span className="text-slate-600 dark:text-[#b3b3b3]">
                Tổng vốn: <b className="text-rose-600">{formatCurrency(data.totalCost)}</b>
              </span>
              <span className="text-slate-600 dark:text-[#b3b3b3]">
                Lợi nhuận: <b className="text-emerald-600">{formatCurrency(data.totalRevenue - data.totalCost)}</b>
              </span>
            </div>
          )}
        </>
      )}
    </Modal>
  );
};

export default ProductSalesHistoryModal;
