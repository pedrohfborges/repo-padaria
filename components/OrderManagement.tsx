import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Company,
  Order,
  OrderItem,
  Product,
  CompanyProductSetting,
  RecurringOrderConfig,
} from '../types';
import Button from './common/Button';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  TrashIcon,
  XMarkIcon,
  PlusIcon,
  CheckCircleIcon,
  EyeIcon,
  ClipboardDocumentListIcon,
  CalendarDaysIcon,
} from './Icons';
import {
  getEffectiveOrderUnitPrice,
  getProductGramsPerUnit,
  getSettingPriceUnit,
} from '../src/lib/pricing';

const formatBRL = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const getTodayLocalDate = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const ViewSignatureModal = ({
  sellerSignature,
  sellerTime,
  buyerSignature,
  buyerTime,
  onClose,
}: {
  sellerSignature?: string;
  sellerTime?: string;
  buyerSignature?: string;
  buyerTime?: string;
  onClose: () => void;
}) =>
  createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
    <div
      className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
        <h3 className="text-base font-display font-semibold text-slate-900">
          Assinaturas Coletadas
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {sellerSignature && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-medium text-slate-600">Vendedor</h4>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center min-h-[120px]">
              <img src={sellerSignature} alt="Assinatura Vendedor" className="max-h-24" />
              <p className="text-[11px] font-mono text-slate-500 mt-2">
                {sellerTime ? new Date(sellerTime).toLocaleString('pt-BR') : '—'}
              </p>
            </div>
          </div>
        )}

        {buyerSignature && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-medium text-slate-600">Comprador</h4>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center min-h-[120px]">
              <img src={buyerSignature} alt="Assinatura Comprador" className="max-h-24" />
              <p className="text-[11px] font-mono text-slate-500 mt-2">
                {buyerTime ? new Date(buyerTime).toLocaleString('pt-BR') : '—'}
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="px-6 py-4 border-t border-slate-100 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </div>
    </div>,
    document.body
  );

const SignatureModal = ({
  title,
  onSave,
  onClose,
}: {
  title: string;
  onSave: (signature: string) => void;
  onClose: () => void;
}) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    setIsDrawing(true);
    const pos = getPos(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    }
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing) return;
    const pos = getPos(e);
    canvasRef.current?.getContext('2d')?.lineTo(pos.x, pos.y);
    canvasRef.current?.getContext('2d')?.stroke();
  };

  const save = () => {
    const canvas = canvasRef.current;
    if (canvas) onSave(canvas.toDataURL('image/png'));
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <h3 className="text-base font-display font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="border border-slate-200 rounded-xl bg-slate-50 overflow-hidden">
            <canvas
              ref={canvasRef}
              width={400}
              height={180}
              className="w-full h-44 cursor-crosshair touch-none bg-white"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={() => setIsDrawing(false)}
              onMouseLeave={() => setIsDrawing(false)}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={() => setIsDrawing(false)}
            />
          </div>
          <p className="text-xs text-slate-400 text-center">
            Desenhe a assinatura na área acima.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const c = canvasRef.current;
              c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
            }}
          >
            Limpar
          </Button>
          <Button type="button" onClick={save}>
            Confirmar Assinatura
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const getOrderRecencyScore = (order: Order): number => {
  if (order.createdAt) {
    const parsed = Date.parse(order.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const idMatch = order.id.match(/(\d{10,})/);
  if (idMatch) {
    const ts = Number(idMatch[1]);
    if (!Number.isNaN(ts)) return ts;
  }
  const dateTs = Date.parse(`${order.date.split('T')[0]}T12:00:00Z`);
  return Number.isNaN(dateTs) ? 0 : dateTs;
};

const AddOrderModal = ({
  products,
  companySettings,
  recurringOrders,
  onSave,
  onClose,
  isDoorSaleMode,
  hideValues = false,
}: {
  products: Product[];
  companySettings: CompanyProductSetting[];
  recurringOrders?: RecurringOrderConfig[];
  onSave: (items: Omit<OrderItem, 'id'>[], date: string) => void;
  onClose: () => void;
  isDoorSaleMode?: boolean;
  hideValues?: boolean;
}) => {
  const [items, setItems] = useState<Omit<OrderItem, 'id' | 'price'>[]>([
    { productName: '', quantity: 1 },
  ]);
  const [orderDate, setOrderDate] = useState<string>(() => getTodayLocalDate());
  const [modalError, setModalError] = useState<string | null>(null);

  const handleLoadPreferred = (period: 'morning' | 'afternoon') => {
    if (recurringOrders) {
      const selectedDate = new Date(orderDate + 'T12:00:00Z');
      const dayOfWeek = selectedDate.getUTCDay();
      const merged = new Map<string, number>();

      recurringOrders.forEach((c) => {
        if (c.period !== period) return;
        const applies =
          c.recurrence.type === 'daily' ||
          (c.recurrence.type === 'weekdays' && dayOfWeek >= 1 && dayOfWeek <= 5) ||
          (c.recurrence.type === 'weekends' && (dayOfWeek === 0 || dayOfWeek === 6)) ||
          (c.recurrence.type === 'custom' && Boolean(c.recurrence.daysOfWeek?.includes(dayOfWeek)));

        if (!applies) return;
        c.items.forEach((it) => {
          if (!it.productName || it.quantity <= 0) return;
          merged.set(it.productName, (merged.get(it.productName) || 0) + it.quantity);
        });
      });

      const loadedItems = Array.from(merged.entries()).map(([productName, quantity]) => ({
        productName,
        quantity,
      }));

      if (loadedItems.length > 0) {
        setItems(loadedItems);
      }
    }
  };

  const validProducts = products.filter((p) => {
    const setting = companySettings.find((s) => s.productId === p.id);
    return setting?.buys && setting?.price > 0;
  });

  const handleAddItem = () => setItems([...items, { productName: '', quantity: 1 }]);
  const handleRemoveItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));
  const handleItemChange = (idx: number, field: string, value: any) => {
    const updated = [...items];
    if (field === 'quantity') {
      if (value === '') {
        (updated[idx] as any)[field] = NaN;
      } else {
        const val = Number(value);
        (updated[idx] as any)[field] = isNaN(val) ? NaN : val;
      }
    } else {
      (updated[idx] as any)[field] = value;
    }
    setItems(updated);
  };

  const itemsTotal = Number(
    items
      .reduce((acc, item) => {
        if (isNaN(item.quantity)) return acc;
        const product = products.find((p) => p.name === item.productName);
        const setting = companySettings.find((s) => s.productId === product?.id);
        return acc + item.quantity * getEffectiveOrderUnitPrice(setting, product);
      }, 0)
      .toFixed(2)
  );

  const totalUnitsInModal = items.reduce(
    (acc, item) => acc + (item.productName && !isNaN(item.quantity) && item.quantity > 0 ? item.quantity : 0),
    0
  );

  const handleSave = () => {
    const validItems = items.filter(
      (it) => it.productName !== '' && !isNaN(it.quantity) && it.quantity > 0
    );
    if (validItems.length === 0) {
      setModalError('Adicione pelo menos um produto com quantidade válida.');
      return;
    }

    const itemsWithPrices = validItems.map((item) => {
      const product = products.find((p) => p.name === item.productName);
      const setting = companySettings.find((s) => s.productId === product?.id);
      const priceUnit = getSettingPriceUnit(setting, product);
      return {
        ...item,
        price: getEffectiveOrderUnitPrice(setting, product),
        billedByWeight: priceUnit === 'KG',
        kgPrice: priceUnit === 'KG' ? setting?.price || 0 : undefined,
        gramsPerUnit: getProductGramsPerUnit(product),
      };
    });

    onSave(itemsWithPrices, orderDate);
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <SaveSuccessPopup
        variant="error"
        title="Verifique os dados"
        message={modalError}
        onClose={() => setModalError(null)}
      />

      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center shrink-0">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">
              {isDoorSaleMode ? 'Nova Venda na Porta' : 'Novo Pedido'}
            </h3>
            <p className="text-xs text-slate-500">
              Selecione a data e os itens {isDoorSaleMode ? 'da venda' : 'do pedido'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Data do Pedido
            </label>
            <input
              type="date"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-orange-500"
            />
          </div>

          {validProducts.length === 0 ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-center">
              <p className="text-xs font-medium text-red-700">
                {hideValues
                  ? 'Este cliente não possui produtos habilitados para lançamento.'
                  : 'Este cliente não possui produtos com preços cadastrados.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[220px] overflow-y-auto">
              {items.map((item, idx) => {
                const product = products.find((p) => p.name === item.productName);
                const setting = companySettings.find((s) => s.productId === product?.id);
                const price = getEffectiveOrderUnitPrice(setting, product);

                return (
                  <div
                    key={idx}
                    className="flex gap-2 items-center bg-slate-50 p-2 rounded-lg border border-slate-200/70"
                  >
                    <select
                      value={item.productName}
                      onChange={(e) => handleItemChange(idx, 'productName', e.target.value)}
                      className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-orange-500"
                    >
                      <option value="">Selecione...</option>
                      {validProducts.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={isNaN(item.quantity) ? '' : item.quantity}
                      placeholder="1"
                      onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                      className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-2 font-mono tabular-nums text-center text-sm text-slate-900 outline-none focus:border-orange-500"
                    />
                    {!hideValues && (
                      <span className="w-20 text-right font-mono tabular-nums text-xs font-medium text-slate-700">
                        {formatBRL((isNaN(item.quantity) ? 0 : item.quantity) * price)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(idx)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {validProducts.length > 0 && (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="flex-1 py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-orange-600 transition-colors cursor-pointer"
                >
                  + Item
                </button>
                {!isDoorSaleMode && recurringOrders?.some((c) => c.period === 'morning') && (
                  <button
                    type="button"
                    onClick={() => handleLoadPreferred('morning')}
                    className="px-3 py-2 bg-slate-100 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    Carregar Manhã
                  </button>
                )}
                {!isDoorSaleMode && recurringOrders?.some((c) => c.period === 'afternoon') && (
                  <button
                    type="button"
                    onClick={() => handleLoadPreferred('afternoon')}
                    className="px-3 py-2 bg-slate-100 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    Carregar Tarde
                  </button>
                )}
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                <span className="text-xs font-medium text-slate-600">
                  {hideValues
                    ? 'Quantidade Total'
                    : isDoorSaleMode
                      ? 'Total da Venda'
                      : 'Total do Pedido'}
                </span>
                <span className="text-base font-mono tabular-nums font-semibold text-slate-900">
                  {hideValues ? `${totalUnitsInModal} un.` : formatBRL(itemsTotal)}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-2.5 shrink-0">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          {validProducts.length > 0 && (
            <Button onClick={handleSave}>
              {isDoorSaleMode ? 'Registrar Venda' : 'Lançar Pedido'}
            </Button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

interface OrderManagementProps {
  companies: Company[];
  selectedCompany: Company | null;
  products: Product[];
  onSelectCompany: (companyId: string) => void;
  onAddOrder: (order: Omit<Order, 'id'>) => string | void;
  onDeleteOrder: (orderId: string) => void;
  onUpdateOrderSignature?: (
    orderId: string,
    signature: string,
    type: 'seller' | 'buyer'
  ) => void;
  isDoorSaleMode?: boolean;
  isManualLaunchMode?: boolean;
  isRestrictedUser?: boolean;
  canDeleteLatestOrder?: boolean;
}

const OrderManagement: React.FC<OrderManagementProps> = ({
  companies,
  selectedCompany,
  products,
  onSelectCompany,
  onAddOrder,
  onDeleteOrder,
  onUpdateOrderSignature,
  isDoorSaleMode = false,
  isManualLaunchMode = false,
  isRestrictedUser = false,
  canDeleteLatestOrder = true,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [sigCollection, setSigCollection] = useState<{
    orderId: string;
    type: 'seller' | 'buyer';
  } | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const getLocalDateString = (offsetDays = 0): string => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const now = new Date();
  const formatDateParts = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const todayStr = getLocalDateString(0);
  const last7Str = getLocalDateString(-6);
  const last30Str = getLocalDateString(-29);
  const monthStartStr = formatDateParts(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEndStr = formatDateParts(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  const activePreset =
    !startDate && !endDate
      ? 'all'
      : startDate === todayStr && endDate === todayStr
        ? 'today'
        : startDate === last7Str && endDate === todayStr
          ? '7d'
          : startDate === monthStartStr && endDate === monthEndStr
            ? 'month'
            : startDate === last30Str && endDate === todayStr
              ? '30d'
              : 'custom';

  const applyPreset = (preset: 'all' | 'today' | '7d' | 'month' | '30d') => {
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === '7d') {
      setStartDate(last7Str);
      setEndDate(todayStr);
    } else if (preset === 'month') {
      setStartDate(monthStartStr);
      setEndDate(monthEndStr);
    } else if (preset === '30d') {
      setStartDate(last30Str);
      setEndDate(todayStr);
    }
  };

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
  };

  const handleCompanySelect = (id: string) => {
    const company = companies.find((c) => c.id === id);
    if (company && (isDoorSaleMode || isManualLaunchMode)) {
      const hasValidProducts = company.productSettings?.some((s) => s.buys && s.price > 0);
      if (!hasValidProducts) {
        setErrorMsg(
          isRestrictedUser
            ? 'Este cliente não possui produtos habilitados para venda na porta.'
            : 'Este cliente não possui produtos com valores cadastrados para venda.'
        );
        onSelectCompany('');
        return;
      }
    }
    setErrorMsg(null);
    onSelectCompany(id);
  };

  const handleSaveOrder = (items: Omit<OrderItem, 'id'>[], date: string) => {
    if (items.length === 0) return;
    const createdId = onAddOrder({
      date,
      items: items.map((it) => ({ ...it, id: Math.random().toString() })),
      status: 'confirmed',
      isDoorSale: isDoorSaleMode,
    });
    setIsAdding(false);
    if (createdId && isDoorSaleMode) {
      setExpandedOrderId(createdId);
    }
    showSuccess(
      isDoorSaleMode ? 'Venda na porta registrada com sucesso.' : 'Pedido lançado com sucesso.'
    );
  };

  const filteredCompanies = isDoorSaleMode
    ? companies.filter((c) => c.doorSale)
    : companies;

  const baseOrders =
    selectedCompany?.orders.filter((o) => {
      if (o.status !== 'confirmed') return false;
      if (o.isBalancePaymentOnly) return false;
      if (isDoorSaleMode) return o.isDoorSale === true;
      if (isManualLaunchMode) return !o.isDoorSale;
      return true;
    }) || [];

  const latestOrderId =
    baseOrders.length > 0
      ? [...baseOrders].sort((a, b) => getOrderRecencyScore(b) - getOrderRecencyScore(a))[0].id
      : null;

  const sortedOrders = baseOrders
    .filter((o) => {
      const orderDate = o.date.split('T')[0];
      if (startDate && orderDate < startDate) return false;
      if (endDate && orderDate > endDate) return false;
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return getOrderRecencyScore(b) - getOrderRecencyScore(a);
    });

  const filteredTotalValue = sortedOrders.reduce(
    (sum, o) =>
      sum + o.items.reduce((acc, it) => acc + it.quantity * (it.price || 0), 0),
    0
  );

  const filteredTotalUnits = sortedOrders.reduce(
    (sum, o) => sum + o.items.reduce((acc, it) => acc + it.quantity, 0),
    0
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {isAdding && (
        <AddOrderModal
          products={products}
          companySettings={selectedCompany?.productSettings || []}
          recurringOrders={selectedCompany?.recurringOrders}
          onSave={handleSaveOrder}
          onClose={() => setIsAdding(false)}
          isDoorSaleMode={isDoorSaleMode}
          hideValues={isRestrictedUser}
        />
      )}
      {sigCollection && (
        <SignatureModal
          title={
            sigCollection.type === 'seller'
              ? 'Assinatura do Vendedor'
              : 'Assinatura do Comprador'
          }
          onSave={(sig) => {
            onUpdateOrderSignature?.(sigCollection.orderId, sig, sigCollection.type);
            setSigCollection(null);
          }}
          onClose={() => setSigCollection(null)}
        />
      )}
      {viewingOrder && (
        <ViewSignatureModal
          sellerSignature={viewingOrder.sellerSignature}
          sellerTime={viewingOrder.sellerSignatureTime}
          buyerSignature={viewingOrder.buyerSignature}
          buyerTime={viewingOrder.buyerSignatureTime}
          onClose={() => setViewingOrder(null)}
        />
      )}

      {/* Unified Toolbar & Filters */}
      <div className="bg-white border border-slate-200/80 rounded-xl p-4 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-2 lg:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {isDoorSaleMode ? 'Cliente (Venda na Porta)' : 'Selecionar Cliente'}
            </label>
            <select
              value={selectedCompany?.id || ''}
              onChange={(e) => handleCompanySelect(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer"
            >
              <option value="" disabled>
                Selecione um cliente...
              </option>
              {filteredCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Data Inicial
            </label>
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15">
              <CalendarDaysIcon className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 outline-none cursor-pointer"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Data Final
            </label>
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15">
              <CalendarDaysIcon className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 outline-none cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 border-t border-slate-100">
          <nav
            aria-label="Período de pedidos"
            className="flex items-center gap-5 border-b border-slate-200 overflow-x-auto overflow-y-hidden"
          >
            {(
              [
                { id: 'all', label: 'Todo período' },
                { id: 'today', label: 'Hoje' },
                { id: '7d', label: 'Últimos 7 dias' },
                { id: 'month', label: 'Este mês' },
                { id: '30d', label: 'Últimos 30 dias' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyPreset(opt.id)}
                className={`pb-2.5 text-xs whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                  activePreset === opt.id
                    ? 'border-orange-600 text-orange-600 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => applyPreset('all')}
                className="pb-2.5 text-xs font-medium text-orange-600 hover:text-orange-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Limpar datas
              </button>
            )}
          </nav>

          <div className="flex flex-wrap items-center gap-3 justify-between sm:justify-end">
            {selectedCompany && (
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                <span>{sortedOrders.length} registro(s)</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-semibold text-slate-800">
                  {isRestrictedUser
                    ? `${filteredTotalUnits} un.`
                    : formatBRL(filteredTotalValue)}
                </span>
              </div>
            )}

            {(isDoorSaleMode || isManualLaunchMode) && selectedCompany && (
              <Button onClick={() => setIsAdding(true)}>
                <PlusIcon className="h-4 w-4" />
                {isDoorSaleMode ? 'Nova Venda na Porta' : 'Lançar Pedido'}
              </Button>
            )}
          </div>
        </div>
      </div>

      <SaveSuccessPopup
        variant="error"
        title="Atenção!"
        message={errorMsg}
        onClose={() => setErrorMsg(null)}
      />

      <SaveSuccessPopup
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      {/* Orders List */}
      {selectedCompany ? (
        sortedOrders.length > 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100">
            {sortedOrders.map((order) => {
              const isExpanded = expandedOrderId === order.id;
              const totalOrder = order.items.reduce(
                (acc, it) => acc + it.quantity * (it.price || 0),
                0
              );
              const totalOrderUnits = order.items.reduce((acc, it) => acc + it.quantity, 0);
              const canDeleteThisOrder = isRestrictedUser
                ? canDeleteLatestOrder && order.id === latestOrderId
                : true;
              const signedCount =
                (order.sellerSignature ? 1 : 0) + (order.buyerSignature ? 1 : 0);

              return (
                <div key={order.id}>
                  <div
                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                    className={`px-5 py-3.5 flex justify-between items-center gap-3 cursor-pointer hover:bg-slate-50/80 transition-colors ${
                      isExpanded ? 'bg-slate-50/60' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                      <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                        {new Date(order.date + 'T12:00:00Z').toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      <span className="text-xs text-slate-500">
                        {order.items.length} item(ns)
                        {isRestrictedUser ? ` · ${totalOrderUnits} un.` : ''}
                        {order.isDoorSale ? ' · Venda na Porta' : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {!isRestrictedUser ? (
                        <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                          {formatBRL(totalOrder)}
                        </span>
                      ) : (
                        <span
                          className={`text-xs font-medium ${
                            signedCount === 2 ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {signedCount === 2
                            ? 'Assinado'
                            : signedCount === 1
                              ? '1/2 assinaturas'
                              : 'Sem assinatura'}
                        </span>
                      )}
                      {canDeleteThisOrder && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteOrder(order.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title={
                            isRestrictedUser
                              ? 'Excluir último pedido'
                              : 'Excluir registro'
                          }
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                      <svg
                        className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-5 py-4 bg-slate-50/50 border-t border-slate-100">
                      <div className="flex flex-col md:flex-row gap-4 items-start">
                        <div className="flex-1 w-full">
                          <div className="bg-white rounded-lg border border-slate-200/80 divide-y divide-slate-100">
                              {order.items.map((it, idx) => {
                                const prod = products.find((p) => p.name === it.productName);
                                const setting = prod
                                  ? selectedCompany?.productSettings?.find(
                                      (s) => s.productId === prod.id
                                    )
                                  : undefined;
                                const isByWeight =
                                  it.billedByWeight !== undefined
                                    ? it.billedByWeight
                                    : getSettingPriceUnit(setting, prod) === 'KG';
                                const grams = it.gramsPerUnit || getProductGramsPerUnit(prod);
                                const totalKg = (it.quantity * grams) / 1000;
                                const displayPrice =
                                  isByWeight && it.kgPrice && it.kgPrice > 0
                                    ? it.kgPrice
                                    : it.price || 0;

                                return (
                                  <div
                                    key={idx}
                                    className="px-4 py-2.5 flex justify-between items-center text-sm"
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                                        {it.quantity}x
                                      </span>
                                      <span className="font-medium text-slate-800">
                                        {it.productName}
                                      </span>
                                      {!isRestrictedUser ? (
                                        <span className="text-xs font-mono tabular-nums text-slate-400">
                                          {isByWeight ? (
                                            <>
                                              (
                                              {totalKg.toLocaleString('pt-BR', {
                                                minimumFractionDigits: 3,
                                                maximumFractionDigits: 3,
                                              })}{' '}
                                              kg · {formatBRL(displayPrice)}/kg)
                                            </>
                                          ) : (
                                            <>({formatBRL(displayPrice)}/un)</>
                                          )}
                                        </span>
                                      ) : (
                                        isByWeight && (
                                          <span className="text-xs font-mono tabular-nums text-slate-400">
                                            (
                                            {totalKg.toLocaleString('pt-BR', {
                                              minimumFractionDigits: 3,
                                              maximumFractionDigits: 3,
                                            })}{' '}
                                            kg)
                                          </span>
                                        )
                                      )}
                                    </div>
                                    {!isRestrictedUser && (
                                      <span className="font-mono tabular-nums font-medium text-slate-900">
                                        {formatBRL(it.quantity * (it.price || 0))}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                              </div>
                          </div>

                        {isDoorSaleMode && (
                          <div className="w-full md:w-64 space-y-2.5">
                            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-200/80">
                              <div>
                                <p className="text-xs font-medium text-slate-700">Vendedor</p>
                                {order.sellerSignature ? (
                                  <p className="text-[11px] font-mono text-emerald-700 flex items-center gap-1 mt-0.5">
                                    <CheckCircleIcon className="h-3.5 w-3.5" />
                                    {new Date(order.sellerSignatureTime!).toLocaleTimeString(
                                      'pt-BR',
                                      { hour: '2-digit', minute: '2-digit' }
                                    )}
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-slate-400 mt-0.5">Pendente</p>
                                )}
                              </div>
                              {!order.sellerSignature ? (
                                <Button
                                  variant="primary"
                                  className="px-3 py-1.5 text-xs"
                                  onClick={() =>
                                    setSigCollection({ orderId: order.id, type: 'seller' })
                                  }
                                >
                                  Assinar
                                </Button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setViewingOrder(order)}
                                  className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  title="Visualizar assinatura"
                                >
                                  <EyeIcon className="h-4 w-4" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-slate-200/80">
                              <div>
                                <p className="text-xs font-medium text-slate-700">Comprador</p>
                                {order.buyerSignature ? (
                                  <p className="text-[11px] font-mono text-emerald-700 flex items-center gap-1 mt-0.5">
                                    <CheckCircleIcon className="h-3.5 w-3.5" />
                                    {new Date(order.buyerSignatureTime!).toLocaleTimeString(
                                      'pt-BR',
                                      { hour: '2-digit', minute: '2-digit' }
                                    )}
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-slate-400 mt-0.5">Pendente</p>
                                )}
                              </div>
                              {!order.buyerSignature ? (
                                <Button
                                  variant="primary"
                                  className="px-3 py-1.5 text-xs"
                                  onClick={() =>
                                    setSigCollection({ orderId: order.id, type: 'buyer' })
                                  }
                                >
                                  Assinar
                                </Button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setViewingOrder(order)}
                                  className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  title="Visualizar assinatura"
                                >
                                  <EyeIcon className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-xl">
            <ClipboardDocumentListIcon className="h-9 w-9 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              {baseOrders.length > 0 && (startDate || endDate)
                ? 'Nenhum pedido encontrado neste período'
                : 'Nenhum pedido registrado'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {baseOrders.length > 0 && (startDate || endDate)
                ? 'Ajuste as datas selecionadas ou limpe o filtro para visualizar todo o histórico.'
                : isDoorSaleMode
                  ? 'Lance a primeira venda na porta para este cliente.'
                  : 'Os pedidos confirmados deste cliente aparecerão aqui.'}
            </p>
            {baseOrders.length > 0 && (startDate || endDate) ? (
              <div className="mt-4">
                <Button variant="secondary" onClick={() => applyPreset('all')}>
                  Limpar Filtro de Data
                </Button>
              </div>
            ) : (
              (isDoorSaleMode || isManualLaunchMode) && (
                <div className="mt-4">
                  <Button onClick={() => setIsAdding(true)}>
                    <PlusIcon className="h-4 w-4" />
                    {isDoorSaleMode ? 'Nova Venda na Porta' : 'Lançar Pedido'}
                  </Button>
                </div>
              )
            )}
          </div>
        )
      ) : (
        <div className="text-center py-16 bg-white border border-dashed border-slate-200 rounded-xl">
          <ClipboardDocumentListIcon className="h-9 w-9 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Selecione um cliente</h3>
          <p className="text-xs text-slate-500 mt-1">
            Escolha um cliente no seletor acima para visualizar ou lançar pedidos.
          </p>
        </div>
      )}
    </div>
  );
};

export default OrderManagement;
