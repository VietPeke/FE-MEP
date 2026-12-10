/**
 * Trang Xuất kho - Hỗ trợ xuất nhiều sản phẩm trong 1 phiếu.
 * Đầy đủ thông tin chứng từ: số phiếu, ngày xuất, giờ xuất, đối tượng xuất, lý do.
 */
import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { Card } from '../../../shared/components/Card';
import { Button } from '../../../shared/components/Button';
import { Modal } from '../../../shared/components/Modal';
import Icon from '../../../shared/components/Icon';
import { useAuth } from '../../../shared/hooks/useAuth';
import { hasPermission } from '../../../shared/utils/permissions';
import {
  createOutwardInventory,
  confirmOutwardInventory,
  getOutwardInventories,
  getProductsLookup,
  getInwardBySupplier,
  getInwardInventories,
  getInwardReturnableItems,
} from '../services/inventoryService';
import { getSuppliers } from '../services/supplierService';
import { InventoryHistoryCard } from '../components/stock/InventoryHistoryCard';

const extractList = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  if (Array.isArray(response?.result?.items)) return response.result.items;
  return [];
};

const normalizeExportRows = (item, index) => {
  const itemsList = Array.isArray(item?.items) ? item.items : [];
  const totalQuantity = itemsList.reduce((acc, curr) => acc + Number(curr?.quantity || 0), 0);
  const productNames = itemsList.map((i) => i.productName || '').filter(Boolean);
  const quantities = itemsList.map((i) => Number(i.quantity || 0));
  const productName = productNames.length > 0 ? productNames.join('\n') : 'Sản phẩm xuất kho';
  const quantityDisplay =
    quantities.length > 0
      ? quantities.map((q) => q.toLocaleString('vi-VN')).join('\n')
      : String(item?.quantity || 0);
  const ticketCode = item?.ticketCode || `EX-${index + 1}`;
  let partyName = '';
  try {
    partyName = localStorage.getItem(`outward_party_${ticketCode}`) || '';
  } catch { }

  return [
    {
      id: item?.stockTicketId || item?.id || `EXP-${index + 1}`,
      stockTicketId: item?.stockTicketId || item?.id,
      ticketCode,
      productName,
      quantity: totalQuantity || item?.quantity || 0,
      quantityDisplay,
      date: item?.createdAt || item?.Date || '',
      reason: item?.reason || item?.Reason || '',
      status: item?.status || item?.Status || 'COMPLETED',
      cancelReason: item?.cancelReason || '',
      partyName: item?.supplierName || partyName,
      supplierName: item?.supplierName,
    },
  ];
};

const getItemKey = (item) => item.branchProductId || item.productId || item.id || item.Id;

const REASON_OPTIONS = [
  {
    value: 'Xuất trả nhà cung cấp',
    label: 'Xuất trả nhà cung cấp',
    description:
      'Sử dụng khi xuất trả lại hàng hóa bị lỗi, hỏng hoặc không đúng cam kết cho Nhà cung cấp.',
  },
  {
    value: 'Xuất hủy / Hao hụt',
    label: 'Xuất hủy / Hao hụt',
    description:
      'Sử dụng khi xuất loại bỏ hàng hóa bị hết hạn sử dụng, hỏng hóc, vỡ nát trong quá trình lưu kho.',
  },
  {
    value: 'Xuất sử dụng nội bộ',
    label: 'Xuất sử dụng nội bộ',
    description:
      'Sử dụng khi xuất hàng hóa để làm hàng mẫu (sample), tặng nhân viên, hoặc phục vụ hoạt động nội bộ công ty.',
  },
];

const getOutwardType = (reason) => {
  if (
    reason === 'Xuất trả nhà cung cấp' ||
    reason === 'Trả hàng nhà cung cấp' ||
    reason === 'Xuất trả NCC'
  )
    return 1;
  if (reason === 'Xuất hủy / Hao hụt' || reason === 'Xuất hủy') return 2;
  if (reason === 'Xuất sử dụng nội bộ' || reason === 'Xuất nội bộ / Điều chuyển') return 3;
  return 3;
};

const TARGET_OPTIONS = [
  { value: 'Nhà cung cấp', label: 'Nhà cung cấp' },
  { value: 'Nội bộ', label: 'Nội bộ' },
  { value: '__other__', label: 'Khác...' },
];

const nowDateTime = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
};

export const StockExport = () => {
  const today = nowDateTime();
  const { user } = useAuth();
  const canCreate = hasPermission(user, 'STOCK_OUTWARD_CREATE');
  const canConfirm = hasPermission(user, 'STOCK_OUTWARD_CONFIRM');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [exports, setExports] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [globalError, setGlobalError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Excel import
  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const [ticketCode, setTicketCode] = useState('');
  const [exportDate, setExportDate] = useState(today.date);
  const [exportTime, setExportTime] = useState(today.time);
  const [targetType, setTargetType] = useState('Nhà cung cấp');
  const [targetName, setTargetName] = useState('');
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [inwardTickets, setInwardTickets] = useState([]);
  const [selectedInwardTicket, setSelectedInwardTicket] = useState(null);
  const [loadingInwardTickets, setLoadingInwardTickets] = useState(false);
  const [inwardTicketSearch, setInwardTicketSearch] = useState('');
  const [inwardDropdownOpen, setInwardDropdownOpen] = useState(false);
  const [inwardSearchMode, setInwardSearchMode] = useState('supplier'); // 'supplier' | 'product' | 'code'
  // ref chặn effect clear/refetch khi NCC được auto-set từ việc chọn đơn (scope "tất cả đơn")
  const suppressInwardEffectRef = useRef(false);
  // ref tránh fetch lại "tất cả đơn nhập" liên tục mỗi lần mở dropdown
  const allInwardLoadedRef = useRef(false);
  const [reasonType, setReasonType] = useState('Xuất trả nhà cung cấp');
  const [note, setNote] = useState('');

  const [items, setItems] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedQuantity, setSelectedQuantity] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const filteredProducts = useMemo(() => {
    const kw = productSearch.toLowerCase().trim();
    return products.filter((p) => {
      if (items.some((i) => getItemKey(i) === getItemKey(p))) return false;
      if (!kw) return true;
      const name = (p.productName || p.ProductName || '').toLowerCase();
      const code = (p.productCode || p.ProductCode || '').toLowerCase();
      return name.includes(kw) || code.includes(kw);
    });
  }, [products, items, productSearch]);

  // Map supplierId -> tên NCC (backend không trả supplierName trong list đơn nhập)
  const supplierMap = useMemo(() => {
    const map = {};
    suppliers.forEach((s) => {
      const id = s.id || s.supplierId;
      if (id) map[String(id)] = s.supplierName || s.name || s.fullName || s.companyName || '';
    });
    return map;
  }, [suppliers]);

  const supplierNameOf = (val) => (typeof val === 'string' ? val : '') || '';

  const loadData = async (filterParams = {}) => {
    setIsLoading(true);
    try {
      const queryParams = { pageNumber: 1, pageSize: 100, ...filterParams };

      try {
        const res = await getProductsLookup({ pageSize: 500 });
        const productItems = extractList(res);
        setProducts(productItems);
      } catch {
        setProducts([]);
        setGlobalError('Không thể tải danh sách sản phẩm.');
      }

      try {
        const exportsResponse = await getOutwardInventories(queryParams);
        const exportItems = extractList(exportsResponse)
          .flatMap(normalizeExportRows)
          .filter(Boolean);
        setExports(exportItems);
      } catch {
        setExports([]);
        setGlobalError((prev) => prev || 'Không thể tải lịch sử phiếu xuất kho.');
      }

      try {
        const suppliersResponse = await getSuppliers({ pageNumber: 1, pageSize: 200 });
        setSuppliers(extractList(suppliersResponse));
      } catch {
        setSuppliers([]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Reload products when NCC changes
  useEffect(() => {
    const filterParams = {};
    if (targetType === 'Nhà cung cấp' && targetName) {
      filterParams.supplierId = targetName;
    }
    loadData(filterParams);
  }, [targetName, targetType]);

  const ticketSeqRef = useRef(1);

  const generateTicketCode = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const seq = String(ticketSeqRef.current).padStart(3, '0');
    ticketSeqRef.current += 1;
    return `PX-${datePart}-${seq}`;
  };

  const openModal = () => {
    const t = nowDateTime();
    setTicketCode(generateTicketCode());
    setExportDate(t.date);
    setExportTime(t.time);
    setTargetType('Nhà cung cấp');
    setTargetName('');
    setSelectedSupplier(null);
    setInwardTickets([]);
    setSelectedInwardTicket(null);
    setInwardTicketSearch('');
    setInwardSearchMode('supplier');
    allInwardLoadedRef.current = false;
    suppressInwardEffectRef.current = false;
    setReasonType('Xuất trả nhà cung cấp');
    setNote('');
    setItems([]);
    setSelectedProductId('');
    setSelectedQuantity('');
    setProductSearch('');
    setStatusMessage('');
    setFieldErrors({});
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (!isSubmitting) setIsModalOpen(false);
  };

  // Fetch inward tickets when supplier is selected (for Return to Supplier)
  useEffect(() => {
    // NCC được auto-set từ việc chọn đơn (scope "tất cả đơn") -> không clear/refetch
    if (suppressInwardEffectRef.current) {
      suppressInwardEffectRef.current = false;
      return;
    }
    if (targetType !== 'Nhà cung cấp') {
      setInwardTickets([]);
      setSelectedInwardTicket(null);
      return;
    }
    if (!selectedSupplier) {
      // Chưa chọn NCC -> sẽ tải tất cả đơn khi mở dropdown; reset cờ để refetch lần sau
      allInwardLoadedRef.current = false;
      setSelectedInwardTicket(null);
      return;
    }
    const supplierId = selectedSupplier.id || selectedSupplier.supplierId;
    if (!supplierId) return;

    const fetchInwardTickets = async () => {
      setLoadingInwardTickets(true);
      try {
        const res = await getInwardBySupplier(supplierId);
        setInwardTickets(extractList(res));
      } catch {
        setInwardTickets([]);
      } finally {
        setLoadingInwardTickets(false);
      }
    };
    fetchInwardTickets();
  }, [selectedSupplier, targetType]);

  // Khi đã chọn NCC -> ẩn chế độ "Tên NCC", ép về "Mã đơn" nếu đang ở đó
  useEffect(() => {
    if (selectedSupplier && inwardSearchMode === 'supplier') {
      setInwardSearchMode('code');
    }
  }, [selectedSupplier, inwardSearchMode]);

  const handleInwardTicketChange = async (ticketId) => {
    if (!ticketId) {
      setSelectedInwardTicket(null);
      setItems((prev) => prev.filter((i) => !i.inwardTicketItemId));
      return;
    }
    try {
      const res = await getInwardReturnableItems(ticketId);
      const returnableItems = res?.data?.items || res?.data || [];
      if (!Array.isArray(returnableItems) || returnableItems.length === 0) {
        setStatusMessage('Lỗi: Phiếu nhập này không còn sản phẩm nào có thể trả.');
        return;
      }
      setSelectedInwardTicket({ ticketId });
      const autoItems = returnableItems.map((ri) => {
        const activeProduct = products.find((p) => 
          String(getItemKey(p)) === String(ri.branchProductId) || 
          (p.productCode && ri.productCode && p.productCode === ri.productCode)
        );
        
        const finalId = activeProduct ? getItemKey(activeProduct) : ri.branchProductId;
        const actualStock = activeProduct 
          ? (activeProduct.actualStock ?? activeProduct.availableStock ?? activeProduct.stock ?? activeProduct.quantity ?? 0) 
          : (ri.actualStock || 0);

        return {
          branchProductId: finalId,
          productId: finalId,
          productCode: ri.productCode || '',
          productName: ri.productName || '',
          unit: ri.unitName || '',
          quantity: 0,
          maxStock: Math.min(ri.maxReturnableQuantity, Number(actualStock)),
          unitPrice: ri.unitPrice || 0,
          inwardTicketItemId: ri.inwardTicketItemId,
          priceLocked: true,
        };
      });
      setItems(autoItems);
      setStatusMessage('');
    } catch (err) {
      console.error('[StockExport] Lỗi tải returnable items:', err);
      setStatusMessage('Lỗi: Không thể tải danh sách sản phẩm có thể trả. ' + (err?.message || ''));
    }
  };

  // Tải tất cả đơn nhập (dùng cho scope rộng khi chưa chọn NCC)
  // Lọc server-side: chỉ đơn PURCHASE + COMPLETED (khớp điều kiện trả hàng).
  // Controller cap pageSize=100 -> tối đa 100 đơn gần nhất.
  const fetchAllInwardTickets = async () => {
    setLoadingInwardTickets(true);
    try {
      const res = await getInwardInventories({
        status: 'COMPLETED',
        ticketType: 'PURCHASE',
        pageSize: 100,
      });
      setInwardTickets(extractList(res));
      allInwardLoadedRef.current = true;
    } catch {
      setInwardTickets([]);
    } finally {
      setLoadingInwardTickets(false);
    }
  };

  // Chọn 1 đơn từ dropdown. Nếu chưa set NCC -> tự set NCC theo đơn đó.
  const handleSelectInwardTicket = (t) => {
    const tId = t.stockTicketId || t.ticketId;
    if (!selectedSupplier && t.supplierId) {
      const s = suppliers.find((x) => String(x.id || x.supplierId) === String(t.supplierId));
      if (s) {
        // chặn effect clear/refetch khi NCC được auto-set
        suppressInwardEffectRef.current = true;
        setSelectedSupplier(s);
        setTargetName(s.supplierName || s.name || s.fullName || s.companyName || '');
        setFieldErrors((prev) => ({ ...prev, targetName: false }));
        // Thu hẹp danh sách về đơn của NCC này (tránh hiện đơn NCC khác khi mở lại)
        const sid = String(s.id || s.supplierId);
        setInwardTickets((prev) =>
          prev.filter((x) => String(x.supplierId || x.SupplierId || '') === sid)
        );
      }
    }
    handleInwardTicketChange(tId);
    setInwardDropdownOpen(false);
    setInwardTicketSearch('');
  };

  const filteredInwardTickets = useMemo(() => {
    const kw = inwardTicketSearch.toLowerCase().trim();
    return inwardTickets.filter((t) => {
      if (!kw) return true;
      if (inwardSearchMode === 'code') {
        const code = (t.ticketCode || t.TicketCode || '').toLowerCase();
        const date = t.createdAt ? new Date(t.createdAt).toLocaleDateString('vi-VN') : '';
        return code.includes(kw) || date.includes(kw);
      }
      if (inwardSearchMode === 'product') {
        const items = Array.isArray(t.items) ? t.items : Array.isArray(t.Items) ? t.Items : [];
        return items.some((i) =>
          String(i.productName || i.ProductName || '').toLowerCase().includes(kw)
        );
      }
      // supplier
      const sid = String(t.supplierId || t.SupplierId || '');
      const supName =
        supplierNameOf(t.supplierName || t.SupplierName) ||
        supplierNameOf(supplierMap[sid]) ||
        supplierNameOf(t.supplier?.supplierName || t.supplier?.name);
      return String(supName).toLowerCase().includes(kw);
    });
  }, [inwardTickets, inwardTicketSearch, inwardSearchMode, supplierMap]);

  const resolvedReason = reasonType;

  const getProductStock = (product) => {
    const stock =
      product.actualStock ?? product.availableStock ?? product.stock ?? product.quantity ?? 0;
    return Number(stock);
  };

  const getUnit = (p) =>
    p.baseUnit?.name ||
    p.baseUnit?.Name ||
    p.BaseUnit?.name ||
    p.BaseUnit?.Name ||
    p.unit ||
    p.Unit ||
    p.unitName ||
    p.UnitName ||
    '';

  const addItem = useCallback(() => {
    const id = selectedProductId;
    const qty = Number(selectedQuantity);
    if (!id) return setStatusMessage('Lỗi: Vui lòng chọn sản phẩm');
    if (!qty || qty <= 0) return setStatusMessage('Lỗi: Số lượng phải lớn hơn 0');

    const product = products.find((p) => getItemKey(p) === id);
    if (!product) return setStatusMessage('Lỗi: Không tìm thấy sản phẩm');

    const stock = getProductStock(product);

    setItems((prev) => {
      const key = getItemKey(product);
      const existing = prev.find((i) => getItemKey(i) === key);
      const currentQty = existing ? existing.quantity : 0;
      const newQty = currentQty + qty;

      if (newQty > stock) {
        setStatusMessage(
          `Lỗi: Vượt tồn kho! "${product.productName || product.ProductName}" chỉ còn ${stock} ${getUnit(product)}`
        );
        return prev;
      }

      if (existing) {
        return prev.map((i) => (getItemKey(i) === key ? { ...i, quantity: newQty } : i));
      }
      return [
        ...prev,
        {
          branchProductId: product.branchProductId || null,
          productId: getItemKey(product),
          productCode: product.productCode || product.ProductCode || '',
          productName: product.productName || product.ProductName || '',
          unit: getUnit(product),
          quantity: qty,
          maxStock: stock,
          unitPrice: 0,
        },
      ];
    });

    setSelectedProductId('');
    setSelectedQuantity('');
    setStatusMessage('');
  }, [selectedProductId, selectedQuantity, products]);

  const removeItem = (key) => setItems((prev) => prev.filter((i) => getItemKey(i) !== key));

  const updateItemQty = (key, qty) => {
    const numQty = Number(String(qty).replace(/[^0-9]/g, ''));
    if (!numQty || numQty <= 0) {
      setItems((prev) => prev.map((i) => (getItemKey(i) === key ? { ...i, quantity: 0 } : i)));
      setStatusMessage('');
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (getItemKey(i) !== key) return i;
        const max = i.maxStock ?? 999999;
        const clamped = Math.min(numQty, max);
        if (numQty > max) {
          setStatusMessage(`Đã chạm tồn kho tối đa: ${max} ${i.unit || ''}`);
        } else {
          setStatusMessage('');
        }
        return { ...i, quantity: clamped };
      })
    );
  };

  const updateItemPrice = (key, price) => {
    const cleaned = String(price).replace(/[^0-9]/g, '');
    setItems((prev) =>
      prev.map((i) =>
        getItemKey(i) === key ? { ...i, unitPrice: cleaned ? Number(cleaned) : 0 } : i
      )
    );
  };

  const handleDownloadTemplate = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const res = await fetch(
        `${process.env.REACT_APP_API_URL}/api/outwardinventoryexcel/template`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) throw new Error('Tải template thất bại');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Template_XuatKho_Excel.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setGlobalError(err.message || 'Không thể tải template');
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    setGlobalError('');
    try {
      const token = localStorage.getItem('authToken');
      const formData = new FormData();
      formData.append('File', file);
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/outwardinventoryexcel/parse`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (data?.success) {
        const { validRows, errors, groups } = data.data;
        if (errors && errors.length > 0) {
          // Có lỗi -> hiện preview trong modal để user xem
          setImportResult(data.data);
        }
        // Đổ dữ liệu valid vào form items
        if (validRows && validRows.length > 0) {
          // Đảm bảo có đủ dữ liệu sản phẩm để tra cứu tồn kho
          const existingIds = new Set(products.map((p) => String(getItemKey(p))));
          let availableProducts = products;
          
          const missingIds = validRows
            .filter((row) => {
              const pid = String(row.productId || row.resolvedProductId || '');
              if (pid && existingIds.has(pid)) return false;
              // If it can be matched by productCode, it's not missing
              if (row.maSanPham && products.some(p => String(p.productCode) === String(row.maSanPham))) return false;
              return true;
            })
            .map((row) => String(row.productId || row.resolvedProductId || ''));
            
          if (missingIds.length > 0) {
            try {
              const allRes = await getProductsLookup({ pageSize: 1000 });
              const allItems = extractList(allRes);
              availableProducts = allItems;
              if (allItems.length > products.length) setProducts(allItems);
            } catch { }
          }

          const mappedItems = validRows.map((row) => {
            const pid = row.productId || row.resolvedProductId || '';
            const matchedProduct = availableProducts.find(
              (p) =>
                String(getItemKey(p)) === String(pid) ||
                String(p.productId || p.Id || '') === String(pid) ||
                String(p.productCode || p.ProductCode || '') === String(pid) ||
                (p.productCode && row.maSanPham && p.productCode === row.maSanPham)
            );
            const finalId = matchedProduct ? getItemKey(matchedProduct) : pid;
            const stock = matchedProduct ? (matchedProduct.actualStock ?? matchedProduct.availableStock ?? matchedProduct.stock ?? matchedProduct.quantity ?? 0) : 0;
            const unit = matchedProduct ? getUnit(matchedProduct) : '';
            return {
              branchProductId: finalId,
              productId: finalId,
              productCode: row.maSanPham || '',
              productName: row.tenSanPham || '',
              unit,
              quantity: Number(row.soLuong || 0),
              unitPrice: 0,
              maxStock: stock,
            };
          });
          setItems(mappedItems);
          if (mappedItems.length === 0 && errors && errors.length > 0) {
            setStatusMessage(
              'File có lỗi, không có dòng nào hợp lệ để nạp. Vui lòng sửa file Excel và thử lại.'
            );
          } else if (mappedItems.length > 0 && errors && errors.length > 0) {
            setStatusMessage(
              `Đã nạp ${mappedItems.length} dòng hợp lệ. ${errors.length} dòng lỗi bị bỏ qua.`
            );
          } else if (mappedItems.length > 0) {
            setStatusMessage(
              `Đã nạp ${mappedItems.length} sản phẩm từ Excel. Kiểm tra và xác nhận xuất kho.`
            );
          }
          if (groups && groups.length === 1) {
            const lyDo = groups[0].lyDo;
            if (lyDo === 'Trả NCC' || lyDo === 'Tra NCC') {
              setTargetType('Nhà cung cấp');
              setReasonType('Xuất trả nhà cung cấp');
            } else if (lyDo === 'Xuất hủy' || lyDo === 'Xuat huy') {
              setTargetType('Nội bộ');
              setReasonType('Xuất hủy / Hao hụt');
            } else if (lyDo === 'Điều chuyển' || lyDo === 'Dieu chuyen') {
              setTargetType('Nội bộ');
              setReasonType('Xuất sử dụng nội bộ');
            }
          }
          if (!data.data.hasErrors) {
            setImportResult(null);
            setStatusMessage(
              `Đã nạp ${mappedItems.length} sản phẩm từ Excel. Kiểm tra và xác nhận xuất kho.`
            );
          }
        }
      } else {
        setStatusMessage('Lỗi: ' + (data?.message || 'Parse thất bại'));
      }
    } catch (err) {
      setStatusMessage('Lỗi: ' + (err.message || 'Lỗi import file'));
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const isSale = false;

  const summary = useMemo(() => {
    const qty = exports.reduce((total, item) => total + Number(item.quantity || 0), 0);
    return { totalExports: exports.length, totalQuantity: qty, monthlyCount: exports.length };
  }, [exports]);

  const validateForm = () => {
    const errors = [];
    const fields = {};

    if (!exportDate.trim()) {
      errors.push('Chưa chọn ngày xuất kho');
      fields.exportDate = true;
    }

    if (!targetName.trim()) {
      const label =
        targetType === 'Nhà cung cấp'
          ? 'tên nhà cung cấp'
          : targetType === 'Nội bộ'
            ? 'tên đơn vị / bộ phận'
            : 'tên đối tượng xuất';
      errors.push(`Chưa nhập ${label}`);
      fields.targetName = true;
    }

    if (!items.length) {
      errors.push('Chưa thêm sản phẩm nào vào phiếu xuất');
      fields.items = true;
    }

    items.forEach((item) => {
      const isDeleted = !products.some((p) => String(getItemKey(p)) === String(getItemKey(item)));
      
      if (isDeleted) {
        errors.push(`Sản phẩm "${item.productName}" không tồn tại trong hệ thống (đã bị xóa), vui lòng xóa khỏi phiếu`);
        fields[`qty_${getItemKey(item)}`] = true;
      } else if (!item.quantity || Number(item.quantity) <= 0) {
        errors.push(`Sản phẩm "${item.productName}" chưa nhập số lượng hoặc số lượng không hợp lệ`);
        fields[`qty_${getItemKey(item)}`] = true;
      } else if (item.maxStock != null && Number(item.quantity) > item.maxStock) {
        errors.push(`Sản phẩm "${item.productName}" vượt quá tồn kho (tối đa: ${item.maxStock})`);
        fields[`qty_${getItemKey(item)}`] = true;
      }
    });

    setFieldErrors(fields);
    return errors;
  };

  const handleSubmit = async (event, isDraft = false) => {
    if (event && event.preventDefault) {
      event.preventDefault();
    }

    if (!canCreate) {
      setStatusMessage('Bạn không có quyền tạo phiếu xuất kho');
      return;
    }

    if (!isDraft && !canConfirm) {
      setStatusMessage('Bạn không có quyền xác nhận xuất kho (Cần quyền Duyệt phiếu). Vui lòng chọn Lưu chờ duyệt.');
      return;
    }

    const errors = validateForm();
    if (errors.length > 0) {
      setStatusMessage(errors.join('; '));
      return;
    }

    const reasonText = resolvedReason.trim();

    setIsSubmitting(true);
    setStatusMessage('');

    try {
      const payload = {
        outwardType: getOutwardType(resolvedReason),
        reason: reasonText,
        note: note || reasonText,
        ...(targetName.trim() && { partyName: targetName.trim() }),
        ...(ticketCode.trim() && { ticketCode: ticketCode.trim() }),
        ...(selectedSupplier && { supplierId: selectedSupplier.id || selectedSupplier.supplierId }),
        ...(selectedInwardTicket && { inwardTicketId: selectedInwardTicket.ticketId }),
        items: items.map((i) => ({
          branchProductId: i.productId || i.branchProductId,
          quantity: Number(i.quantity || 0),
          unitPrice: Number(i.unitPrice || 0),
          ...(i.inwardTicketItemId && { inwardTicketItemId: i.inwardTicketItemId }),
        })),
      };
      setStatusMessage('Đang tạo phiếu xuất kho...');
      const createRes = await createOutwardInventory(payload);
      const ticketId = createRes?.data?.ticketId || createRes?.data?.stockTicketId;
      const newTicketCode = createRes?.data?.ticketCode || ticketId;

      if (newTicketCode && targetName.trim()) {
        try {
          localStorage.setItem(`outward_party_${newTicketCode}`, targetName.trim());
        } catch { } // eslint-disable-line no-empty
      }

      if (ticketId) {
        if (isDraft) {
          setStatusMessage(
            `Đã tạo phiếu chờ duyệt thành công! Phiếu: ${createRes?.data?.ticketCode || ticketId}`
          );
        } else {
          setStatusMessage('Đang xác nhận để trừ tồn kho...');
          await confirmOutwardInventory(ticketId);
          setStatusMessage(
            `Xuất kho thành công! Phiếu: ${createRes?.data?.ticketCode || ticketId}`
          );
        }
      } else {
        setStatusMessage('Tạo phiếu thành công.');
      }

      await loadData();
      setIsModalOpen(false);
    } catch (error) {
      const errors = error?.data?.errors;
      let msg;
      if (errors) {
        if (typeof errors === 'object' && !Array.isArray(errors)) {
          msg = Object.entries(errors)
            .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(', ') : msgs}`)
            .join(' | ');
        } else {
          msg = String(errors);
        }
      } else {
        msg = error?.message || 'Không thể tạo hoặc xác nhận phiếu xuất kho';
      }
      setStatusMessage(`Lỗi: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-[#e5e5e5]">Xuất kho</h1>
          <p className="mt-1 text-gray-600 dark:text-[#999999]">
            Ghi nhận và quản lý các phiếu xuất từ kho
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 shadow-sm dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400">
            {isLoading ? 'Đang tải dữ liệu xuất kho...' : 'Sẵn sàng tạo phiếu'}
          </div>
          <Button
            variant="primary"
            onClick={openModal}
            disabled={!canCreate}
            title={canCreate ? '' : 'Bạn không có quyền tạo phiếu xuất kho'}
            className="flex items-center gap-2"
          >
            <Icon name="add" size={20} />
            Xuất hàng
          </Button>
        </div>
      </div>

      {/* Error banner */}
      {globalError && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 shadow-sm dark:border-red-800 dark:bg-red-950/30">
          <svg
            className="mt-0.5 h-5 w-5 shrink-0 text-red-500"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div className="flex-1">
            <p className="font-semibold text-red-800 dark:text-red-300">Đã xảy ra lỗi</p>
            <p className="mt-1 text-sm text-red-700 dark:text-red-400">{globalError}</p>
          </div>
          <button
            type="button"
            onClick={() => setGlobalError('')}
            className="shrink-0 rounded p-1 text-red-400 hover:bg-red-100 hover:text-red-600 dark:text-red-500 dark:hover:bg-red-900/30"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <div className="py-4 text-center">
            <div className="text-3xl font-bold text-blue-600">{summary.totalExports}</div>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#999999]">Tổng phiếu xuất</p>
          </div>
        </Card>
        <Card>
          <div className="py-4 text-center">
            <div className="text-3xl font-bold text-green-600">{summary.totalQuantity}</div>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#999999]">Tổng số lượng xuất</p>
          </div>
        </Card>
        <Card>
          <div className="py-4 text-center">
            <div className="text-3xl font-bold text-yellow-600">{summary.monthlyCount}</div>
            <p className="mt-1 text-sm text-gray-600 dark:text-[#999999]">Trong tháng</p>
          </div>
        </Card>
      </div>

      <InventoryHistoryCard
        title="Lịch sử phiếu xuất kho"
        type="OUTWARD"
        tickets={exports}
        isLoading={isLoading}
        onReload={loadData}
        onNotify={(notifyObj) => setStatusMessage(notifyObj.message)}
      />

      {/* ==================== MODAL TẠO PHIẾU XUẤT ==================== */}
      <Modal isOpen={isModalOpen} onClose={closeModal} title="Tạo phiếu xuất kho" size="5xl">
        {reasonType !== 'Xuất trả nhà cung cấp' && (
          <div className="mb-4 flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx,.xls"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleDownloadTemplate}
              disabled={importing}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icon name="download" size={16} /> Tải file Excel mẫu
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#404040] dark:bg-[#1a1a1a] dark:text-[#b3b3b3] dark:hover:bg-[#333333]"
            >
              <Icon name="upload_file" size={16} /> {importing ? 'Đang import...' : 'Nhập từ Excel'}
            </button>
            {importing && (
              <span className="text-xs text-slate-500 dark:text-[#999999]">Đang xử lý file...</span>
            )}
          </div>
        )}
        <form className="space-y-5" onSubmit={handleSubmit}>
          {/* Error / Status Banner */}
          {statusMessage &&
            (() => {
              const msg = statusMessage.toLowerCase();
              const isError =
                msg.includes('lỗi') ||
                msg.includes('chưa') ||
                msg.includes('tối thiểu') ||
                msg.includes('không hợp lệ') ||
                msg.includes('vượt') ||
                msg.includes('quyền');
              return (
                <div
                  className={`flex items-start gap-3 rounded-lg border p-4 ${isError
                      ? 'border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-950/30 dark:text-red-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-400'
                    }`}
                >
                  <Icon
                    name={isError ? 'error' : 'check_circle'}
                    size={20}
                    className="mt-0.5 shrink-0"
                  />
                  <div
                    className={`flex-1 text-sm font-semibold ${isError ? 'text-red-800 dark:text-red-300' : 'text-emerald-800 dark:text-emerald-400'}`}
                  >
                    {statusMessage}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusMessage('');
                      setFieldErrors({});
                    }}
                    className="shrink-0 rounded p-1 opacity-60 hover:opacity-100"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              );
            })()}

          {importResult && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
              <div className="mb-3">
                <h3 className="font-bold text-amber-800 dark:text-amber-300">
                  Kết quả import: {importResult.validRows?.length || 0} dòng hợp lệ,{' '}
                  {importResult.errors?.length || 0} lỗi
                </h3>
              </div>
              {importResult.errors?.length > 0 && (
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {importResult.errors.map((err, i) => (
                    <p key={i} className="text-sm text-red-600 dark:text-red-400">
                      Dòng {err.rowNumber}: {err.errorMessage}
                    </p>
                  ))}
                </div>
              )}
              {importResult.groups?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {importResult.groups.map((g, i) => (
                    <span
                      key={i}
                      className="rounded bg-white px-2 py-1 text-xs text-slate-600 dark:bg-[#272727] dark:text-[#b3b3b3]"
                    >
                      {g.lyDo}: {g.itemCount} SP - {g.totalValue?.toLocaleString('vi-VN')} VNĐ
                    </span>
                  ))}
                </div>
              )}
              {importResult.validRows?.length > 0 && (
                <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                  Các dòng hợp lệ đã được nạp vào form bên dưới.
                </p>
              )}
            </div>
          )}

          {/* --- THÔNG TIN CHỨNG TỪ --- */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-[#333333] dark:bg-[#1a1a1a]/50">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-600 dark:text-[#b3b3b3]">
              Thông tin chứng từ
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Số phiếu xuất */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                  Số phiếu xuất{' '}
                  <span className="font-normal text-slate-400 dark:text-[#808080]"></span>
                </label>
                <input
                  type="text"
                  placeholder="PX-20260704-001"
                  className="w-full rounded-lg border border-slate-300 bg-blue-50/40 px-3 py-2 font-mono text-sm font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 dark:border-[#404040] dark:bg-blue-950/30 dark:text-[#b3b3b3]"
                  value={ticketCode}
                  onChange={(e) => setTicketCode(e.target.value)}
                />
              </div>

              {/* Ngày xuất */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                  Ngày xuất <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 ${fieldErrors.exportDate
                      ? 'border-red-400 bg-red-50 dark:border-red-700 dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]'
                    }`}
                  value={exportDate}
                  onChange={(e) => {
                    setExportDate(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, exportDate: false }));
                  }}
                />
              </div>

              {/* Giờ xuất */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                  Giờ xuất
                </label>
                <input
                  type="time"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                  value={exportTime}
                  onChange={(e) => setExportTime(e.target.value)}
                />
              </div>

              {/* Đối tượng xuất kho */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                  Đối tượng xuất <span className="text-red-500">*</span>
                </label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value);
                    setTargetName('');
                    const targetReasonMap = {
                      'Nhà cung cấp': 'Xuất trả nhà cung cấp',
                      'Nội bộ': 'Xuất sử dụng nội bộ',
                    };
                    const mapped = targetReasonMap[e.target.value];
                    if (mapped) setReasonType(mapped);
                  }}
                >
                  {TARGET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tên đối tượng */}
            {targetType !== '__other__' && (
              <div className="mt-3">
                {!(targetType === 'Nhà cung cấp' && reasonType === 'Xuất trả nhà cung cấp') && (
                  <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                    {targetType === 'Nhà cung cấp' ? 'Tên nhà cung cấp' : 'Tên đơn vị / bộ phận'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                )}
                {targetType === 'Nhà cung cấp' ? (
                  <>
                    {reasonType !== 'Xuất trả nhà cung cấp' && (
                      <select
                        className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 ${fieldErrors.targetName
                          ? 'border-red-400 bg-red-50 dark:border-red-700 dark:bg-red-950/30'
                          : 'border-slate-300 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]'
                        }`}
                        value={
                          selectedSupplier ? selectedSupplier.id || selectedSupplier.supplierId || '' : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            setSelectedSupplier(null);
                            setTargetName('');
                            return;
                          }
                          const s = suppliers.find((x) => (x.id || x.supplierId) === val);
                          setSelectedSupplier(s || null);
                          setTargetName(s ? (s.supplierName || s.name || s.fullName || s.companyName || '') : '');
                          setFieldErrors((prev) => ({ ...prev, targetName: false }));
                        }}
                      >
                        <option value="">-- Chọn nhà cung cấp --</option>
                        {suppliers.map((s) => (
                          <option
                            key={s.id || s.supplierId}
                            value={s.id || s.supplierId}
                          >
                          {s.supplierName || s.name || s.fullName || s.companyName || 'NCC'}
                        </option>
                      ))}
                      </select>
                    )}
                    {/* Đơn nhập hàng tham chiếu */}
                    {reasonType === 'Xuất trả nhà cung cấp' && (
                      <div className="mt-3">
                        <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                          Đơn nhập hàng tham chiếu
                        </label>
                        <div className="relative mt-1.5">
                          <button
                            type="button"
                            className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                            onClick={() => {
                              if (!loadingInwardTickets) {
                                setInwardDropdownOpen((o) => !o);
                                setInwardTicketSearch('');
                                // Chưa chọn NCC -> tải tất cả đơn nhập (lần đầu mở)
                                if (!selectedSupplier && !allInwardLoadedRef.current) {
                                  fetchAllInwardTickets();
                                }
                              }
                            }}
                            disabled={loadingInwardTickets}
                          >
                            <span className={selectedInwardTicket ? 'text-slate-800 dark:text-[#e5e5e5]' : 'text-slate-400 dark:text-[#808080]'}>
                              {loadingInwardTickets
                                ? 'Đang tải...'
                                : selectedInwardTicket
                                  ? (() => {
                                    const t = inwardTickets.find(
                                      (x) => (x.stockTicketId || x.ticketId) === selectedInwardTicket.ticketId
                                    );
                                    return t
                                      ? `${t.ticketCode || t.TicketCode} - ${t.createdAt ? new Date(t.createdAt).toLocaleDateString('vi-VN') : ''} (${t.itemsCount || t.ItemsCount || 0} SP)`
                                      : '-- Chọn đơn nhập hàng --';
                                  })()
                                  : inwardTickets.length === 0
                                    ? '-- Không có đơn nhập nào --'
                                    : selectedSupplier
                                      ? '-- Chọn đơn nhập hàng của NCC này --'
                                      : '-- Chọn đơn nhập hàng (tìm theo NCC / sản phẩm / mã đơn) --'}
                            </span>
                            <Icon
                              name="expand_more"
                              size={18}
                              className={`text-slate-400 transition-transform ${inwardDropdownOpen ? 'rotate-180' : ''}`}
                            />
                          </button>

                          {inwardDropdownOpen && (
                            <>
                              <div
                                className="fixed inset-0 z-10"
                                onClick={() => {
                                  setInwardDropdownOpen(false);
                                  setInwardTicketSearch('');
                                }}
                              />
                              <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#333333] dark:bg-[#1a1a1a]">
                                <div className="border-b border-slate-100 p-3 dark:border-[#333333]">
                                  {/* Chọn chế độ tìm kiếm */}
                                  <div className="mb-2 flex gap-1">
                                    {[
                                      ...(selectedSupplier ? [] : [{ key: 'supplier', label: 'Tên NCC' }]),
                                      { key: 'product', label: 'Tên sản phẩm' },
                                      { key: 'code', label: 'Mã đơn' },
                                    ].map((m) => (
                                      <button
                                        key={m.key}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setInwardSearchMode(m.key);
                                          setInwardTicketSearch('');
                                        }}
                                        className={`flex-1 rounded-md border-b-2 px-2 py-1.5 text-xs font-medium transition ${inwardSearchMode === m.key
                                          ? 'border-[#004785] text-[#004785] dark:text-[#7fb3ff]'
                                          : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-[#b3b3b3]'
                                          }`}
                                      >
                                        {m.label}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="relative">
                                    <Icon
                                      name="search"
                                      size={16}
                                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                    />
                                    <input
                                      type="text"
                                      placeholder={
                                        inwardSearchMode === 'supplier'
                                          ? 'Tìm theo tên NCC...'
                                          : inwardSearchMode === 'product'
                                            ? 'Tìm theo tên sản phẩm...'
                                            : 'Tìm theo mã phiếu hoặc ngày...'
                                      }
                                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                                      value={inwardTicketSearch}
                                      onChange={(e) => setInwardTicketSearch(e.target.value)}
                                      autoFocus
                                      onClick={(e) => e.stopPropagation()}
                                    />
                                  </div>
                                </div>

                                <div className="max-h-52 overflow-y-auto">
                                  {filteredInwardTickets.length === 0 ? (
                                    <div className="px-4 py-6 text-center text-sm text-slate-400">
                                      {inwardTicketSearch.trim()
                                        ? 'Không tìm thấy phiếu nhập phù hợp'
                                        : 'Không có phiếu nhập nào'}
                                    </div>
                                  ) : (
                                    filteredInwardTickets.map((t) => {
                                      const tId = t.stockTicketId || t.ticketId;
                                      const isSelected = selectedInwardTicket?.ticketId === tId;
                                      const itemsArr = Array.isArray(t.items) ? t.items : Array.isArray(t.Items) ? t.Items : [];
                                      const count = t.itemsCount || t.ItemsCount || itemsArr.length || 0;
                                      const sid = String(t.supplierId || t.SupplierId || '');
                                      const nccName =
                                        supplierNameOf(t.supplierName || t.SupplierName) ||
                                        supplierNameOf(supplierMap[sid]) ||
                                        supplierNameOf(t.supplier?.supplierName || t.supplier?.name) ||
                                        '—';
                                      return (
                                        <button
                                          key={tId}
                                          type="button"
                                          className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-blue-50 dark:hover:bg-[#333333] ${isSelected ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/30 dark:text-blue-400' : 'text-slate-700 dark:text-[#e5e5e5]'
                                            }`}
                                          onClick={() => handleSelectInwardTicket(t)}
                                        >
                                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500 dark:bg-[#272727] dark:text-[#b3b3b3]">
                                            <Icon name="receipt_long" size={16} />
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <div className="truncate font-medium">
                                              {t.ticketCode || t.TicketCode}
                                            </div>
                                            <div className="truncate text-xs text-slate-400">
                                              {t.createdAt ? new Date(t.createdAt).toLocaleDateString('vi-VN') : ''} - {count} sản phẩm
                                              {!selectedSupplier && (
                                                <span className="ml-1 font-medium text-slate-500 dark:text-[#b3b3b3]">
                                                  · NCC: {nccName}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                          {isSelected && (
                                            <Icon name="check" size={18} className="shrink-0 text-blue-600" />
                                          )}
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <input
                    type="text"
                    placeholder="VD: Xưởng sản xuất số 1"
                    className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 ${fieldErrors.targetName
                        ? 'border-red-400 bg-red-50 dark:border-red-700 dark:bg-red-950/30'
                        : 'border-slate-300 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]'
                      }`}
                    value={targetName}
                    onChange={(e) => {
                      setTargetName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, targetName: false }));
                    }}
                  />
                )}
              </div>
            )}

            {targetType === '__other__' && (
              <div className="mt-3">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                  Nhập đối tượng xuất <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="VD: Đối tác vận chuyển, Bảo hành..."
                  className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 ${fieldErrors.targetName
                      ? 'border-red-400 bg-red-50 dark:border-red-700 dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]'
                    }`}
                  value={targetName}
                  onChange={(e) => {
                    setTargetName(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, targetName: false }));
                  }}
                />
              </div>
            )}
          </div>

          {/* --- LÝ DO XUẤT --- */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                Lý do xuất kho <span className="text-red-500">*</span>
              </label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                value={reasonType}
                onChange={(e) => {
                  setReasonType(e.target.value);
                  const reasonTargetMap = {
                    'Xuất trả nhà cung cấp': 'Nhà cung cấp',
                    'Xuất hủy / Hao hụt': 'Nội bộ',
                    'Xuất sử dụng nội bộ': 'Nội bộ',
                  };
                  const mapped = reasonTargetMap[e.target.value];
                  if (mapped && targetType !== '__other__') {
                    setTargetType(mapped);
                    setTargetName('');
                  }
                }}
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-2 text-xs text-slate-500 dark:text-[#999999]">
                {REASON_OPTIONS.find((opt) => opt.value === reasonType)?.description ||
                  'Vui lòng chọn một lý do phù hợp với quy trình xuất kho.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-[#b3b3b3]">
                Ghi chú thêm
              </label>
              <input
                type="text"
                placeholder="Ghi chú chi tiết (không bắt buộc)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-200 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          {/* --- DANH SÁCH SẢN PHẨM --- */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-slate-700 dark:text-[#b3b3b3]">
                Danh sách sản phẩm xuất <span className="text-red-500">*</span>
                {fieldErrors.items && (
                  <span className="ml-2 text-xs font-normal text-red-500">
                    — Vui lòng thêm ít nhất 1 sản phẩm
                  </span>
                )}
              </label>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:bg-blue-950/30 dark:text-blue-400">
                {items.length} mặt hàng
              </span>
            </div>

            {/* Dòng thêm mới + combobox tìm kiếm - ẩn khi xuất trả NCC */}
            {reasonType !== 'Xuất trả nhà cung cấp' && (
              <div className="rounded-xl border-2 border-dashed border-blue-200 bg-gradient-to-r from-blue-50/60 to-white p-4 dark:border-blue-800 dark:from-blue-950/30 dark:to-[#1a1a1a]">
                <div className="flex items-end gap-3">
                  <div className="relative min-w-0 flex-1">
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#999999]">
                      Chọn sản phẩm
                    </label>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                      onClick={() => setDropdownOpen((o) => !o)}
                    >
                      <span
                        className={
                          selectedProductId
                            ? 'text-slate-800 dark:text-[#e5e5e5]'
                            : 'text-slate-400 dark:text-[#808080]'
                        }
                      >
                        {selectedProductId
                          ? (() => {
                            const p = products.find((x) => getItemKey(x) === selectedProductId);
                            return p
                              ? `${p.productCode || p.ProductCode || ''} - ${p.productName || p.ProductName || ''}`
                              : '-- Chọn sản phẩm --';
                          })()
                          : '-- Chọn sản phẩm --'}
                      </span>
                      <Icon
                        name="expand_more"
                        size={18}
                        className={`text-slate-400 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {dropdownOpen && (
                      <div className="absolute left-0 right-0 z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#333333] dark:bg-[#1a1a1a]">
                        <div className="border-b border-slate-100 p-3 dark:border-[#333333]">
                          <div className="relative">
                            <Icon
                              name="search"
                              size={16}
                              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-[#808080]"
                            />
                            <input
                              type="text"
                              placeholder="Tìm theo tên hoặc mã sản phẩm..."
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5] dark:focus:bg-[#272727]"
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              autoFocus
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        </div>
                        <div className="max-h-52 overflow-y-auto">
                          {filteredProducts.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-slate-400 dark:text-[#808080]">
                              {productSearch.trim()
                                ? 'Không tìm thấy sản phẩm phù hợp'
                                : 'Tất cả sản phẩm đã được thêm'}
                            </div>
                          ) : (
                            filteredProducts.map((product) => {
                              const idValue = getItemKey(product);
                              const isActive = selectedProductId === idValue;
                              const stock = getProductStock(product);
                              return (
                                <button
                                  key={idValue}
                                  type="button"
                                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-blue-50 dark:hover:bg-[#333333] ${isActive
                                      ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-[#272727] dark:text-blue-300'
                                      : 'text-slate-700 dark:text-[#b3b3b3]'
                                    }`}
                                  onClick={() => {
                                    setSelectedProductId(idValue);
                                    setDropdownOpen(false);
                                    setProductSearch('');
                                  }}
                                >
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 dark:bg-[#272727] dark:text-[#999999]">
                                    {product.productCode || product.ProductCode || '-'}
                                  </span>
                                  <span className="flex-1 truncate dark:text-[#d4d4d4]">
                                    {product.productName || product.ProductName}
                                  </span>
                                  <span
                                    className={`shrink-0 text-xs font-medium ${stock <= 0 ? 'text-red-500' : stock < 10 ? 'text-amber-600' : 'text-emerald-600'}`}
                                  >
                                    {stock <= 0 ? 'Hết hàng' : `Còn ${stock} ${getUnit(product)}`}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}

                    {dropdownOpen && (
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => {
                          setDropdownOpen(false);
                          setProductSearch('');
                        }}
                      />
                    )}
                  </div>

                  <div className="w-36">
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#999999]">
                      Số lượng
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="SL"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                      value={selectedQuantity}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        if (!raw) {
                          setSelectedQuantity('');
                          setStatusMessage('');
                          return;
                        }
                        if (selectedProductId) {
                          const prod = products.find((p) => getItemKey(p) === selectedProductId);
                          if (prod) {
                            const stock = getProductStock(prod);
                            const num = Number(raw);
                            if (num > stock) {
                              setSelectedQuantity(String(stock));
                              setStatusMessage(
                                `Đã chạm tồn kho tối đa: ${stock} ${prod.unit || prod.unitName || ''}`
                              );
                              return;
                            }
                            setStatusMessage('');
                            setSelectedQuantity(raw);
                            return;
                          }
                        }
                        setSelectedQuantity(raw);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addItem();
                        }
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={addItem}
                    className="flex h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-[#004785] px-5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#003566] active:scale-95"
                  >
                    <Icon name="add" size={18} />
                    Thêm
                  </button>
                </div>

                {selectedProductId &&
                  (() => {
                    const prod = products.find((p) => getItemKey(p) === selectedProductId);
                    if (!prod) return null;
                    const stock = getProductStock(prod);
                    const unit = getUnit(prod);
                    const isOver = selectedQuantity && Number(selectedQuantity) > stock;
                    return (
                      <div className="mt-2 flex items-center gap-2 text-[11px]">
                        <Icon
                          name="inventory_2"
                          size={14}
                          className={
                            stock <= 0
                              ? 'text-red-400'
                              : stock < 10
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }
                        />
                        <span
                          className={
                            stock <= 0
                              ? 'font-semibold text-red-500'
                              : stock < 10
                                ? 'font-semibold text-amber-600'
                                : 'text-slate-500 dark:text-[#999999]'
                          }
                        >
                          Tồn kho: {stock} {unit}
                        </span>
                        {isOver && (
                          <span className="font-semibold text-red-500">(đã chạm giới hạn)</span>
                        )}
                      </div>
                    );
                  })()}
              </div>
            )}

            {/* Bảng sản phẩm đã thêm */}
            {items.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm dark:border-[#333333]">
                <table className="w-full table-fixed text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-white dark:border-[#333333] dark:from-[#1a1a1a] dark:to-[#1a1a1a]">
                      <th className="w-10 py-3 pl-5 pr-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        #
                      </th>
                      <th className="w-24 px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        Mã SP
                      </th>
                      <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        Tên sản phẩm
                      </th>
                      <th className="w-16 px-3 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        ĐVT
                      </th>
                      <th className="w-20 px-3 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        Tồn kho
                      </th>
                      <th className="w-32 px-3 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        Số lượng xuất
                      </th>
                      {isSale && (
                        <>
                          <th className="w-28 px-2 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                            Đơn giá
                          </th>
                          <th className="w-28 px-2 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                            Thành tiền
                          </th>
                        </>
                      )}
                      <th className="w-10 py-3 pl-1 pr-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-[#808080]">
                        Xóa
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-[#333333]">
                    {items.map((item, idx) => {
                      const key = getItemKey(item);
                      const isDeleted = !products.some((p) => String(getItemKey(p)) === String(key));
                      const maxStock = item.maxStock ?? 999999;
                      const isOverStock = item.quantity > maxStock;
                      return (
                        <tr
                          key={key}
                          className={`group transition-colors ${isDeleted ? 'bg-slate-50/70 opacity-60 grayscale dark:bg-[#1a1a1a]/70' : isOverStock ? 'bg-red-50/50 hover:bg-red-100/50 dark:bg-red-950/20 dark:hover:bg-red-950/40' : 'hover:bg-blue-50/30 dark:hover:bg-[#333333]'}`}
                        >
                          <td className="py-3 pl-5 pr-2 text-center">
                            <span
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${isOverStock ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' : 'bg-slate-100 text-slate-500 dark:bg-[#272727] dark:text-[#b3b3b3]'}`}
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="w-24 truncate px-3 py-3">
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:bg-[#272727] dark:text-[#b3b3b3]">
                              {item.productCode || 'N/A'}
                            </span>
                          </td>
                          <td className="truncate px-3 py-3">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isOverStock ? 'bg-red-100 text-red-500 dark:bg-red-900/30 dark:text-red-400' : 'bg-slate-100 text-slate-400 dark:bg-[#272727] dark:text-[#808080]'}`}
                              >
                                <Icon name="inventory_2" size={16} />
                              </div>
                              <span className="truncate text-[13px] font-semibold text-slate-800 dark:text-[#e5e5e5]">
                                {item.productName}
                              </span>
                              {isDeleted && (
                                <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-[#404040] dark:text-[#b3b3b3]">
                                  Đã xóa
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className="text-[12px] text-slate-500 dark:text-[#999999]">
                              {item.unit || '---'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span
                              className={`text-[12px] font-semibold ${maxStock <= 0 ? 'text-red-600' : maxStock < 10 ? 'text-amber-600' : 'text-emerald-600'}`}
                            >
                              {maxStock <= 0 ? 'Hết' : maxStock}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <div
                              className={`inline-flex items-center rounded-lg border shadow-sm ${isOverStock ? 'border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950/30' : 'border-slate-200 bg-white dark:border-[#404040] dark:bg-[#272727]'}`}
                            >
                              <button
                                type="button"
                                disabled={isDeleted}
                                onClick={() =>
                                  updateItemQty(key, Math.max(0, (item.quantity || 0) - 1))
                                }
                                className={`flex h-7 w-7 items-center justify-center rounded-l-lg ${isDeleted ? 'cursor-not-allowed text-slate-300 dark:text-[#555]' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-[#808080] dark:hover:bg-[#404040]'}`}
                              >
                                <Icon name="remove" size={14} />
                              </button>
                              <input
                                type="number"
                                min="0"
                                disabled={isDeleted}
                                className={`h-7 w-14 border-x border-slate-200 bg-transparent text-center text-[13px] font-semibold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${isOverStock ? 'text-red-600' : 'text-slate-800 dark:text-[#e5e5e5]'} dark:border-[#404040] ${isDeleted ? 'cursor-not-allowed opacity-50' : ''}`}
                                value={item.quantity}
                                onChange={(e) => updateItemQty(key, e.target.value)}
                              />
                              <button
                                type="button"
                                disabled={isDeleted}
                                onClick={() => updateItemQty(key, (item.quantity || 0) + 1)}
                                className={`flex h-7 w-7 items-center justify-center rounded-r-lg ${isDeleted ? 'cursor-not-allowed text-slate-300 dark:text-[#555]' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-[#808080] dark:hover:bg-[#404040]'}`}
                              >
                                <Icon name="add" size={14} />
                              </button>
                            </div>
                            {isOverStock && (
                              <p className="mt-1 text-[10px] font-semibold text-red-500">
                                Vượt {item.quantity - maxStock}
                              </p>
                            )}
                          </td>
                          {isSale && (
                            <>
                              <td className="px-2 py-3 text-center">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  className="h-8 w-24 rounded-lg border border-slate-200 bg-white px-2 text-right text-[13px] font-semibold text-slate-800 outline-none focus:border-blue-500 dark:border-[#404040] dark:bg-[#272727] dark:text-[#e5e5e5]"
                                  value={
                                    item.unitPrice
                                      ? Number(item.unitPrice).toLocaleString('vi-VN')
                                      : ''
                                  }
                                  onChange={(e) =>
                                    updateItemPrice(key, e.target.value.replace(/[^0-9]/g, ''))
                                  }
                                />
                              </td>
                              <td className="max-w-[160px] truncate px-2 py-3 text-right font-semibold text-blue-700 dark:text-blue-400">
                                {(
                                  Number(item.quantity || 0) * Number(item.unitPrice || 0)
                                ).toLocaleString('vi-VN')}
                              </td>
                            </>
                          )}
                          <td className="py-3 pl-1 pr-3 text-center">
                            <button
                              type="button"
                              onClick={() => removeItem(key)}
                              className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-red-50 hover:text-red-500 dark:text-[#808080] dark:hover:bg-red-900/30 dark:hover:text-red-400"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-10 ${fieldErrors.items
                    ? 'border-red-300 bg-red-50/30 text-red-400 dark:border-red-700 dark:bg-red-950/20'
                    : 'border-slate-200 text-slate-400 dark:border-[#333333] dark:text-[#808080]'
                  }`}
              >
                <Icon name="inventory_2" size={32} className="mb-2 opacity-40" />
                <p className="text-sm font-medium">Chưa có sản phẩm nào</p>
                <p className="mt-1 text-xs">Thêm sản phẩm ở trên để tạo phiếu xuất</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-[#333333]">
            <button
              type="button"
              disabled={isSubmitting}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-[#404040] dark:text-[#b3b3b3] dark:hover:bg-[#333333]"
              onClick={closeModal}
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmitting || !canCreate || items.length === 0}
              title={!canCreate ? 'Bạn không có quyền tạo phiếu xuất kho' : ''}
              className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-400 dark:hover:bg-sky-900/30"
              onClick={(e) => handleSubmit(e, true)}
            >
              Lưu chờ duyệt
            </button>
            <Button
              type="button"
              variant="primary"
              disabled={isSubmitting || !canCreate || items.length === 0}
              title={!canCreate ? 'Bạn không có quyền tạo phiếu xuất kho' : ''}
              onClick={(e) => handleSubmit(e, false)}
            >
              {isSubmitting ? 'Đang xử lý...' : 'Xác nhận xuất kho'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default StockExport;
