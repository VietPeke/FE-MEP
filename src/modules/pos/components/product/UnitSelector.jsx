/**
 * UnitSelector - Component chọn đơn vị tính khi thêm sản phẩm vào giỏ
 * Hiển thị danh sách đơn vị quy đổi, giá tương ứng và số lượng có thể mua
 */
import { useState } from 'react';
import { Modal } from '../../../../shared/components/Modal';
import { Button } from '../../../../shared/components/Button';
import { formatCurrency, trimUnitName } from '../../../../shared/utils/formatCurrency';

const UnitSelector = ({ isOpen, onClose, product, onSelect }) => {
  const [selectedUnitId, setSelectedUnitId] = useState('base');

  if (!product) return null;

  // baseUnit goc that tu DB (kg/cai...), kh phai displayUnit — tranh "bao = 8 tui" sai quy doi
  const baseUnit = trimUnitName(product.baseUnit || product.unit || 'Cái'); // bỏ tiền tố số từ DB
  const baseStock = product.availableStock ?? product.stock ?? 0;
  // API trả về PascalCase (ConversionUnits) - hỗ trợ cả lowercase
  const rawConversionUnits = product.ConversionUnits ?? product.conversionUnits ?? [];

  // Build list: base unit + conversion units
  // Chỉ hiện base unit nếu DirectSale = true
  const baseUnitSellable = product.directSale !== false;
  const units = [
    ...(baseUnitSellable
      ? [{
          id: 'base',
          name: baseUnit,
          convertValue: 1,
          price: product.price,
          description: 'Đơn vị cơ bản',
        }]
      : []),
    ...rawConversionUnits.map((u) => {
      const unitName = trimUnitName(u.UnitName ?? u.unitName ?? u.name ?? baseUnit); // bỏ tiền tố số từ DB
      let convertValue = u.ConvertValue ?? u.convertValue ?? 1;
      const price = u.Price ?? u.price ?? product.price * convertValue;

      // Nếu unitName trùng baseUnit → bỏ qua dòng này (set trùng là data lỗi)
      const isDifferentUnit = unitName.toLowerCase() !== baseUnit.toLowerCase();
      if (!isDifferentUnit) return null;

      // Hiển thị công thức theo đơn vị cha đã setup (vd 1 tui = 10 kg), quy đổi từ hệ số về base
      const parentRaw = u.ConvertFrom ?? u.convertFrom ?? '';
      const parentUnit = trimUnitName(parentRaw) || baseUnit;
      const parentIsBase = parentUnit.toLowerCase() === baseUnit.toLowerCase();
      const parent = rawConversionUnits.find((x) => {
        const n = trimUnitName(x.UnitName ?? x.unitName ?? x.name ?? '');
        return n.toLowerCase() === parentUnit.toLowerCase();
      });
      const parentMul = parentIsBase ? 1 : Number(parent?.ConvertValue ?? parent?.convertValue) || 1;
      const shown = Math.round((convertValue / parentMul) * 100) / 100;

      return {
        id: unitName,
        name: unitName,
        convertValue,
        price,
        description: `1 ${unitName} = ${shown} ${parentUnit}`,
      };
    }),
  ].filter(Boolean);

  const handleSelect = () => {
    const selected = units.find((u) => u.id === selectedUnitId);
    if (selected) {
      onSelect(product, {
        name: selected.name,
        convertValue: selected.convertValue,
        price: selected.price,
      });
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Chọn đơn vị tính"
      size="sm"
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Hủy
          </Button>
          <Button variant="primary" onClick={handleSelect} className="flex-1">
            Thêm vào giỏ
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {/* Product info */}
        <div className="rounded-lg bg-slate-50 p-3 dark:bg-[#1a1a1a]/50">
          <p className="font-semibold text-slate-900 dark:text-[#e5e5e5]">{product.name}</p>
          <p className="text-xs text-slate-500 dark:text-[#999999]">
            SL tồn: {baseStock.toFixed(2)} {baseUnit}
          </p>
        </div>

        {/* Unit list */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-600 dark:text-[#999999]">Chọn đơn vị:</p>
          {units.map((unit) => {
            // baseStock là số base unit
            // convertValue = số base unit trong 1 đơn vị này
            // Max (đơn vị này) = baseStock / convertValue
            // VD: 56 Cuộn, CV=0.01 (Mét) → Max = 56/0.01 = 5600 Mét
            //     56 Cuộn, CV=12 (Thùng) → Max = 56/12 = 4.67 Thùng
            const maxQty = Math.floor(baseStock / unit.convertValue);
            const isDisabled = maxQty <= 0;

            return (
              <button
                key={unit.id}
                onClick={() => !isDisabled && setSelectedUnitId(unit.id)}
                disabled={isDisabled}
                className={`flex w-full items-center justify-between rounded-lg border p-3 transition-all ${
                  selectedUnitId === unit.id
                    ? 'border-[#004785] bg-blue-50 shadow-sm dark:border-blue-400 dark:bg-blue-900/30'
                    : isDisabled
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-50 dark:border-[#333333] dark:bg-[#1a1a1a]'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#333333] dark:bg-[#1a1a1a] dark:hover:bg-[#272727]'
                }`}
              >
                <div className="text-left">
                  <span className="font-semibold text-slate-900 dark:text-[#e5e5e5]">{unit.name}</span>
                  {unit.description && (
                    <span className="ml-2 text-xs text-slate-500 dark:text-[#999999]">{unit.description}</span>
                  )}
                </div>
                <div className="text-right">
                  <span className="block font-bold text-[#004785]">
                    {formatCurrency(unit.price)}
                  </span>
                  <span
                    className={`text-[10px] ${maxQty <= 0 ? 'text-red-500' : 'text-slate-400 dark:text-[#808080]'}`}
                  >
                    Max: {maxQty.toLocaleString('vi-VN')} {unit.name}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};

export default UnitSelector;
