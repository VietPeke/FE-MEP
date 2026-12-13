/** Panel giỏ hàng POS - Danh sách item + số lượng + chiết khấu từng sản phẩm + tạm tính/giảm giá/tổng + nút Thanh toán/Lưu nháp. */
import { useEffect, useRef } from 'react';
import Icon from '../../../../shared/components/Icon';
const formatCurrency = (v) => `${Math.max(0, v).toLocaleString('vi-VN')}đ`;

const handleTotalChange = (item, newTotalRaw) => {
  const lineTotal = item.price * item.quantity;
  const newTotal = Math.max(0, parseFloat(newTotalRaw) || 0);

  let calculatedDiscountPercent = 0;
  if (newTotal < lineTotal) {
    calculatedDiscountPercent = ((lineTotal - newTotal) / lineTotal) * 100;
  } else {
    // newTotal >= lineTotal → no discount, set to 0
    calculatedDiscountPercent = 0;
  }

  return { customTotal: newTotal, calculatedDiscountPercent };
};

const CartItemRow = ({ item, onQtyChange, onRemoveItem }) => {
  const discountPercent = item.discountPercent || 0;
  const lineTotal = item.price * item.quantity;
  // Giới hạn theo đơn vị đang chọn (maxQty đã là tồn khả dụng quy theo đơn vị)
  const stockLimit = item.maxQty || item.stock || 999999;
  const rawValueRef = useRef(lineTotal.toString());

  // Reset rawValueRef when item price/qty change externally
  useEffect(() => {
    rawValueRef.current = (item.price * item.quantity).toString();
  }, [item.price, item.quantity]);

  return (
    <div className="flex items-center gap-x-2">
      {/* Product Image & Info */}
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex h-[72px] w-[72px] flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-[#333333] dark:bg-[#1a1a1a]/50">
          {item.image ? (
            <img className="h-full w-full object-cover" src={item.image} alt={item.name} />
          ) : (
            <span className="text-xs font-bold text-slate-300 dark:text-[#808080]">
              {item.name?.charAt(0) || '?'}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <h5 className="truncate text-sm font-bold text-slate-900 dark:text-[#e5e5e5]">
            {item.name}
          </h5>

          {/* Số lượng đang bán / tồn khả dụng + đơn vị + đơn giá */}
          <span className="mt-0.5 w-fit text-[15px] font-bold text-slate-700 dark:text-[#d4d4d4]">
            {item.quantity}/{item.maxQty ?? item.stock ?? 0} {item.selectedUnit || item.baseUnit}
            <span className="ml-2 text-[13px] font-semibold text-slate-400 dark:text-[#808080]">
              {formatCurrency(item.price || 0)}/{item.selectedUnit || item.baseUnit}
            </span>
          </span>

          {/* Discount badge */}
          {discountPercent > 0 && (
            <span className="mt-0.5 inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400">
              Giảm {discountPercent}%
            </span>
          )}
        </div>
      </div>

      {/* Số lượng + Thành tiền */}
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-x-1.5" role="group" aria-label="Số lượng">
          <button
            onClick={() => onQtyChange(item.id, -1)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 active:scale-95 dark:border-[#333] dark:bg-[#1a1a1a] dark:text-[#999] dark:hover:bg-[#333]"
          >
            −
          </button>
          <div className="flex items-baseline justify-center px-0.5">
            <input
              type="number"
              min="1"
              max={stockLimit}
              step="1"
              defaultValue={item.quantity}
              key={`qty-${item.id}-${item.quantity}`}
              onBlur={(e) => {
                const val = parseInt(e.target.value, 10);
                const safe = isNaN(val) || val < 1 ? 1 : Math.min(val, stockLimit);
                if (safe !== item.quantity) onQtyChange(item.id, safe - item.quantity);
                else e.target.value = String(item.quantity);
              }}
              onKeyDown={(e) => {
                if (e.key === '-' || e.key === 'e' || e.key === '.') e.preventDefault();
                if (e.key === 'Enter') e.target.blur();
              }}
              className="w-5 bg-transparent p-0 text-right text-sm font-bold tabular-nums outline-none [appearance:textfield] dark:text-[#e5e5e5] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </div>
          <button
            onClick={() => onQtyChange(item.id, 1)}
            disabled={item.quantity >= stockLimit}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#333] dark:bg-[#1a1a1a] dark:text-[#999] dark:hover:bg-[#333]"
          >
            +
          </button>
        </div>

        {/* Thành tiền - Editable */}
        <div className="flex min-w-[100px] flex-col items-end">
          <span className="text-[9px] font-medium text-slate-400 dark:text-[#666]">Thành tiền</span>
          <input
            type="text"
            key={`total-${item.id}-${item.quantity}-${item.price}`}
            defaultValue={(Number(item.customTotal) > 0
              ? Number(item.customTotal)
              : lineTotal
            ).toLocaleString('vi-VN')}
            onChange={(e) => {
              const selEnd = e.target.selectionEnd;
              const numStr = e.target.value.replace(/[^0-9]/g, '');
              rawValueRef.current = numStr;
              e.target.value = parseInt(numStr || 0).toLocaleString('vi-VN');
              if (!numStr) return;
              const { customTotal, calculatedDiscountPercent } = handleTotalChange(item, numStr);
              const roundedDiscount = Math.round(calculatedDiscountPercent * 100) / 100;
              window.dispatchEvent(new CustomEvent('cart:discount', { detail: { itemId: item.id, discountPercent: roundedDiscount, customTotal } }));
              setTimeout(() => {
                e.target.setSelectionRange(selEnd || numStr.length, selEnd || numStr.length);
              }, 0);
            }}
            onFocus={(e) => {
              e.target.select();
              rawValueRef.current = e.target.value.replace(/[^0-9]/g, '');
            }}
          onBlur={(e) => {
            const numStr = e.target.value.replace(/[^0-9]/g, '');
            const val = parseInt(numStr || lineTotal, 10);
            if (isNaN(val) || val <= 0) {
              rawValueRef.current = lineTotal.toString();
            }
            e.target.value = parseInt(rawValueRef.current).toLocaleString('vi-VN');
            // When blurred back to default, clear customTotal from state
            const diff = Math.abs(parseInt(rawValueRef.current || 0) - parseInt(lineTotal));
            if (diff < 1) {
              window.dispatchEvent(new CustomEvent('cart:discount', { detail: { itemId: item.id, discountPercent: 0, customTotal: 0 } }));
            }
          }}
          className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-sm font-bold text-[#004785] outline-none transition-colors hover:border-slate-200 focus:border-blue-400 focus:bg-white dark:hover:border-[#333] dark:focus:border-blue-500 dark:focus:bg-[#0f0f0f] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        {discountPercent > 0 && (
          <span className="text-[10px] text-slate-400 line-through">
            ({formatCurrency(lineTotal)})
          </span>
        )}
        </div>
      </div>

      {/* Remove Button */}
      <button
        onClick={() => onRemoveItem(item.id)}
        className="text-base text-slate-300 hover:text-red-600 active:scale-95 dark:text-[#666]"
      >
        <Icon name="close" className="text-base" />
      </button>
    </div>
  );
};

const PosCartPanel = ({
  cart,
  subtotal,
  discountInfo,
  total,
  onClearCart,
  onPay,
  onSaveDraft,
  onPreviewInvoice,
  onQtyChange,
  onRemoveItem,
  payMethod,
  onPayMethodChange,
  isSplitPay,
  onToggleSplitPay,
  embedded,
  disabled = false,
}) => {
  const paymentMethods = [
    ['payments', 'Tiền mặt'],
    ['account_balance', 'Chuyển khoản'],
    ['merge', 'Kết hợp'],
    ['handshake', 'Mua chịu'],
  ];

  return (
    <aside
      className={`flex flex-col bg-white dark:bg-[#0f0f0f] ${
        embedded
          ? 'h-full'
          : 'fixed bottom-12 right-0 top-16 z-30 w-[400px] border-l border-slate-200 shadow-[-4px_0_15px_rgba(0,0,0,0.02)] dark:border-[#333333]'
      }`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 p-4 dark:border-[#333333]">
        <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 dark:text-[#808080]">
          Giỏ hàng hiện tại
        </h3>
        <button
          onClick={onClearCart}
          className="text-slate-400 hover:text-red-600 active:scale-95 dark:text-[#808080]"
        >
          <Icon name="delete" />
        </button>
      </div>

      {/* Danh sách sản phẩm */}
      <div className="custom-scrollbar flex flex-1 flex-col gap-y-4 overflow-y-auto p-4">
        {cart.map((item) => (
          <CartItemRow
            key={item.id}
            item={item}
            onQtyChange={onQtyChange}
            onRemoveItem={onRemoveItem}
          />
        ))}
        {cart.length === 0 && (
          <div className="py-16 text-center text-sm font-semibold text-slate-400 dark:text-[#808080]">
            Giỏ hàng trống
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 bg-slate-50 p-6 dark:border-[#333333] dark:bg-[#1a1a1a]/50">
        <div className="mb-4 flex flex-col gap-y-2">
          <div className="flex justify-between text-xs font-medium text-slate-500 dark:text-[#999999]">
            <span>Tạm tính</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>
          {discountInfo && discountInfo.discountAmount > 0 && (
            <div className="flex justify-between text-xs font-medium text-emerald-600">
              <span>Giảm giá {discountInfo.discountPercent}%</span>
              <span>- {formatCurrency(discountInfo.discountAmount)}</span>
            </div>
          )}
          <div className="my-1 h-px bg-slate-200 dark:bg-[#272727]" />
          <div className="flex items-end justify-between">
            <span className="text-xs font-bold uppercase text-slate-900 dark:text-[#e5e5e5]">
              Tổng cộng
            </span>
            <span className="text-2xl font-black text-[#004785]">
              {formatCurrency(subtotal - (discountInfo?.discountAmount || 0))}
            </span>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-4 gap-1.5">
          {paymentMethods.map(([icon, method]) => (
            <button
              key={method}
              onClick={() => {
                onToggleSplitPay(false);
                onPayMethodChange(method);
              }}
              className={`flex flex-col items-center gap-0.5 rounded-md border py-1.5 text-[10px] font-bold transition-all active:scale-95 ${
                !isSplitPay && payMethod === method
                  ? 'border-[#004785] bg-blue-50 dark:border-blue-400 dark:bg-blue-900/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-[#333333] dark:bg-[#0f0f0f] dark:hover:border-[#404040]'
              }`}
            >
              <Icon
                name={icon}
                className={`text-base ${!isSplitPay && payMethod === method ? 'dark:text-blue-300' : ''}`}
              />
              <span
                className={`text-[9px] font-bold uppercase ${!isSplitPay && payMethod === method ? 'text-slate-600 dark:text-blue-300' : 'text-slate-500 dark:text-[#999999]'}`}
              >
                {method}
              </span>
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            onClick={onSaveDraft}
            className="flex-1 rounded-lg border border-slate-200 bg-white py-3 text-xs font-bold tracking-wider text-slate-600 transition-all hover:border-[#004785] hover:text-[#004785] dark:border-[#333333] dark:bg-[#0f0f0f] dark:text-[#999999]"
          >
            Lưu bản nháp
          </button>
          <button
            onClick={onPay}
            disabled={disabled}
            className={`flex-1 rounded-lg py-3 text-xs font-black uppercase tracking-widest shadow-sm ${
              disabled
                ? 'cursor-not-allowed bg-slate-400 text-slate-200 dark:bg-[#333333] dark:text-[#999999]'
                : 'bg-gradient-to-r from-blue-700 to-[#004785] text-white'
            }`}
          >
            {disabled ? 'ĐANG XỬ LÝ...' : 'THANH TOÁN'}
          </button>
          <button
            onClick={onPreviewInvoice}
            className="flex-1 rounded-lg border border-blue-300 bg-blue-50 py-3 text-xs font-bold tracking-wider text-blue-700 transition-all hover:border-blue-500 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-400"
          >
            In Bản Nháp
          </button>
        </div>
      </div>
    </aside>
  );
};

export default PosCartPanel;
