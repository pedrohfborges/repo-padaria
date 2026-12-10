import React, { useState, useEffect } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Company, IngredientUnit, Order, OrderItem, Product, Recipe, SystemSettings } from '../types';
import Button from './common/Button';
import Avatar from './common/Avatar';
import {
  getProductionOrdersForDate,
  getSkippedProductionDrafts,
  saveSkippedProductionDrafts,
  getDraftSkipKey,
  getLocalDateString as getLocalDateStr,
} from '../src/services/orderService';
import {
  getEffectiveOrderUnitPrice,
  getProductGramsPerUnit,
  getSettingPriceUnit,
} from '../src/lib/pricing';
import {
  CheckCircleIcon,
  CalendarDaysIcon,
  TrashIcon,
  PencilSquareIcon,
  XMarkIcon,
  PlusIcon,
  SunIcon,
  MoonIcon,
  PrinterIcon,
  BookOpenIcon,
} from './Icons';

const EditOrderModal = ({ order, products, onSave, onClose }: any) => {
  const [items, setItems] = useState<Omit<OrderItem, 'id' | 'price'>[]>(
    order.order.items.map((it: any) => ({ productName: it.productName, quantity: it.quantity }))
  );

  const handleItemChange = (index: number, field: 'productName' | 'quantity', value: any) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i === index) {
          if (field === 'quantity') {
            if (value === '') return { ...item, quantity: NaN };
            const val = Number(value);
            return { ...item, quantity: isNaN(val) ? NaN : val };
          }
          return { ...item, [field]: value };
        }
        return item;
      })
    );
  };

  const addItem = () => setItems([...items, { productName: '', quantity: 1 }]);
  const removeItem = (index: number) => setItems(items.filter((_, i) => i !== index));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter(
      (it) => it.productName !== '' && !isNaN(it.quantity) && it.quantity > 0
    );
    if (validItems.length === 0) return;
    onSave(validItems);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={order.company.logoUrl} name={order.company.name} size="sm" />
            <div className="min-w-0">
              <h3 className="text-sm font-display font-semibold text-slate-900 truncate">
                Editar Pedido
              </h3>
              <p className="text-xs text-slate-500 truncate">{order.company.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="space-y-2.5">
            {items.map((item, index) => (
              <div key={index} className="flex gap-2 items-center">
                <select
                  value={item.productName}
                  onChange={(e) => handleItemChange(index, 'productName', e.target.value)}
                  className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500"
                >
                  <option value="">Selecione o produto...</option>
                  {products.map((p: any) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={isNaN(item.quantity) ? '' : item.quantity}
                  placeholder="1"
                  onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                  className="w-20 px-2.5 py-2 border border-slate-200 rounded-lg text-center font-mono tabular-nums text-sm text-slate-900 outline-none focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={() => removeItem(index)}
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                >
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={addItem}
              className="flex items-center justify-center gap-1.5 w-full py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-orange-600 transition-colors cursor-pointer"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Adicionar Item
            </button>
          </div>

          <div className="pt-4 flex justify-end gap-2.5 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Salvar Alterações</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

const LaunchAdHocOrderModal = ({
  companies,
  products,
  onSave,
  onClose,
  defaultDate,
  defaultPeriod,
}: {
  companies: Company[];
  products: Product[];
  onSave: (
    companyId: string,
    items: any[],
    period: 'morning' | 'afternoon',
    date: string
  ) => void;
  onClose: () => void;
  defaultDate: string;
  defaultPeriod?: 'morning' | 'afternoon';
}) => {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [items, setItems] = useState<Omit<OrderItem, 'id' | 'price'>[]>([
    { productName: '', quantity: 1 },
  ]);
  const [orderDate, setOrderDate] = useState<string>(defaultDate);
  const [period, setPeriod] = useState<'morning' | 'afternoon'>(defaultPeriod || 'morning');

  const availableCompanies = companies.filter((c) => c.type === 'PJ' && c.orderScheduling);
  const selectedCompany = availableCompanies.find((c) => c.id === selectedCompanyId);

  const validProducts = products.filter((p) => {
    if (!selectedCompany) return false;
    const setting = selectedCompany.productSettings?.find((s) => s.productId === p.id);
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

  const handleSave = () => {
    if (!selectedCompanyId) return;
    const validItems = items.filter(
      (it) => it.productName !== '' && !isNaN(it.quantity) && it.quantity > 0
    );
    if (validItems.length === 0) return;

    const itemsWithPrices = validItems.map((item) => {
      const product = products.find((p) => p.name === item.productName);
      const setting = selectedCompany?.productSettings?.find(
        (s) => s.productId === product?.id
      );
      const priceUnit = getSettingPriceUnit(setting, product);
      return {
        ...item,
        price: getEffectiveOrderUnitPrice(setting, product),
        billedByWeight: priceUnit === 'KG',
        kgPrice: priceUnit === 'KG' ? setting?.price || 0 : undefined,
        gramsPerUnit: getProductGramsPerUnit(product),
      };
    });

    onSave(selectedCompanyId, itemsWithPrices, period, orderDate);
  };

  const calculateTotal = () => {
    if (!selectedCompany) return 0;
    return items.reduce((acc, item) => {
      if (isNaN(item.quantity)) return acc;
      const product = products.find((p) => p.name === item.productName);
      const setting = selectedCompany.productSettings?.find(
        (s) => s.productId === product?.id
      );
      return acc + item.quantity * getEffectiveOrderUnitPrice(setting, product);
    }, 0);
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">
              Lançar Pedido Manual
            </h3>
            <p className="text-xs text-slate-500">
              Adicione um pedido extra na fila de produção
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

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Cliente PJ (com agendamento)
            </label>
            <select
              value={selectedCompanyId}
              onChange={(e) => {
                setSelectedCompanyId(e.target.value);
                setItems([{ productName: '', quantity: 1 }]);
              }}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 cursor-pointer"
            >
              <option value="">Selecione o cliente...</option>
              {availableCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {selectedCompanyId && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Data de Entrega
                  </label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Turno
                  </label>
                  <select
                    value={period}
                    onChange={(e) => setPeriod(e.target.value as 'morning' | 'afternoon')}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-orange-500 cursor-pointer"
                  >
                    <option value="morning">Manhã</option>
                    <option value="afternoon">Tarde</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-slate-600">Produtos</label>
                {validProducts.length === 0 ? (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-center">
                    <p className="text-xs font-medium text-red-700">
                      Este cliente não possui preços cadastrados na Tabela de Preços.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[220px] overflow-y-auto">
                    {items.map((item, idx) => {
                      const product = products.find((p) => p.name === item.productName);
                      const setting = selectedCompany?.productSettings?.find(
                        (s) => s.productId === product?.id
                      );
                      const price = getEffectiveOrderUnitPrice(setting, product);

                      return (
                        <div
                          key={idx}
                          className="flex gap-2 items-center bg-slate-50 p-2 rounded-lg border border-slate-200/70"
                        >
                          <select
                            value={item.productName}
                            onChange={(e) =>
                              handleItemChange(idx, 'productName', e.target.value)
                            }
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
                            value={isNaN(item.quantity) ? '' : item.quantity}
                            placeholder="1"
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-16 bg-white border border-slate-200 rounded-lg px-2 py-2 font-mono tabular-nums text-center text-sm text-slate-900 outline-none focus:border-orange-500"
                          />
                          <div className="w-20 text-right font-mono tabular-nums text-xs font-medium text-slate-700">
                            {((isNaN(item.quantity) ? 0 : item.quantity) * price).toLocaleString(
                              'pt-BR',
                              {
                                style: 'currency',
                                currency: 'BRL',
                              }
                            )}
                          </div>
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

                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="w-full py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-orange-600 transition-colors cursor-pointer"
                    >
                      + Adicionar Produto
                    </button>
                  </div>
                )}
              </div>

              {validProducts.length > 0 && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center">
                  <span className="text-xs font-medium text-slate-600">Total Estimado</span>
                  <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                    {calculateTotal().toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}
                  </span>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            {selectedCompanyId && validProducts.length > 0 && (
              <Button onClick={handleSave}>Lançar Pedido</Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};


interface RecipePrintEntry {
  productName: string;
  totalQuantity: number;
  yieldQuantity: number;
  batchYield: number;
  ingredients: {
    id: string;
    name: string;
    quantity: number;
    unit: IngredientUnit;
  }[];
  notes?: string;
}

interface RecipePrintPage {
  key: string;
  date: string;
  period: 'morning' | 'afternoon';
  entries: RecipePrintEntry[];
}

interface ReceiptPrintPage {
  key: string;
  date: string;
  period: 'morning' | 'afternoon';
  items: any[];
}

type ProductionPrintData =
  | { mode: 'recipes'; pages: RecipePrintPage[] }
  | { mode: 'receipts'; pages: ReceiptPrintPage[] };

const chunkPairs = <T,>(list: T[]): T[][] => {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += 2) {
    rows.push(list.slice(i, i + 2));
  }
  return rows;
};

const formatBrDateShort = (dateStr: string): string => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

const addDaysToDateStr = (dateStr: string, days: number): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days, 12, 0, 0);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

const getDateRange = (startStr: string, endStr: string, maxDays = 60): string[] => {
  if (!startStr || !endStr || startStr > endStr) return [];
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const cur = new Date(sy, sm - 1, sd, 12, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0);
  const dates: string[] = [];
  while (cur <= end && dates.length < maxDays) {
    const yy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const dd = String(cur.getDate()).padStart(2, '0');
    dates.push(`${yy}-${mm}-${dd}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
};

const formatCalculatedIngredientQty = (qty: number): string => {
  if (!Number.isFinite(qty) || qty <= 0) return '0';
  const rounded2 = Math.round(qty * 100) / 100;
  const finalVal = rounded2 > 0 ? rounded2 : Math.round(qty * 1000) / 1000;
  return finalVal.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: rounded2 > 0 ? 2 : 3,
  });
};

const BulkPrintModal: React.FC<{
  defaultStartDate: string;
  defaultPeriod: 'morning' | 'afternoon';
  buildPages: (
    mode: 'recipes' | 'receipts',
    startDate: string,
    endDate: string,
    periodFilter: 'morning' | 'afternoon' | 'both'
  ) => ProductionPrintData;
  onSyncPreview: (data: ProductionPrintData | null) => void;
  onPrint: (
    mode: 'recipes' | 'receipts',
    startDate: string,
    endDate: string,
    periodFilter: 'morning' | 'afternoon' | 'both'
  ) => void;
  onClose: () => void;
}> = ({ defaultStartDate, defaultPeriod, buildPages, onSyncPreview, onPrint, onClose }) => {
  const [mode, setMode] = useState<'recipes' | 'receipts'>('recipes');
  const [startDate, setStartDate] = useState<string>(defaultStartDate);
  const [hasEndDate, setHasEndDate] = useState<boolean>(false);
  const [endDate, setEndDate] = useState<string>(defaultStartDate);
  const [periodFilter, setPeriodFilter] = useState<'morning' | 'afternoon' | 'both'>(defaultPeriod);

  const effectiveEndDate = hasEndDate ? endDate : startDate;
  const previewData = buildPages(mode, startDate, effectiveEndDate, periodFilter);
  const previewPages = previewData.pages;

  useEffect(() => {
    onSyncPreview(previewPages.length > 0 ? previewData : null);
  }, [mode, startDate, effectiveEndDate, periodFilter, previewPages.length]);

  useEffect(() => {
    return () => {
      onSyncPreview(null);
    };
  }, []);

  const formatBrDate = (dateStr: string) => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  };

  const handleEnableEndDate = () => {
    const base = startDate || defaultStartDate;
    setEndDate(addDaysToDateStr(base, 1));
    setHasEndDate(true);
  };

  const handleRemoveEndDate = () => {
    setHasEndDate(false);
    setEndDate(startDate);
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center shrink-0">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">Imprimir</h3>
            <p className="text-xs text-slate-500">
              Imprima receitas ou pedidos diários para um ou vários dias (cada dia/turno em uma folha)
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

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Mode toggle */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              O que deseja imprimir?
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('recipes')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'recipes'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpenIcon className="h-4 w-4" />
                Receitas
              </button>
              <button
                type="button"
                onClick={() => setMode('receipts')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'receipts'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PrinterIcon className="h-4 w-4" />
                Pedidos Diários
              </button>
            </div>
          </div>

          {/* Date / Date Range */}
          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                {hasEndDate ? 'Data Inicial' : 'Data'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setStartDate(nextStart);
                  if (!hasEndDate || (endDate && nextStart > endDate)) {
                    setEndDate(nextStart);
                  }
                }}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-orange-500"
              />
            </div>

            {hasEndDate ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-600">Data Final</label>
                  <button
                    type="button"
                    onClick={handleRemoveEndDate}
                    className="text-[11px] font-medium text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                    title="Remover data final"
                  >
                    Remover
                  </button>
                </div>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-orange-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Data Final (opcional)
                </label>
                <button
                  type="button"
                  onClick={handleEnableEndDate}
                  className="w-full h-[38px] border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:border-orange-400 hover:text-orange-600 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PlusIcon className="h-4 w-4" />
                  Adicionar Data Final
                </button>
              </div>
            )}
          </div>

          {/* Shift Selector */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Turno</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'morning' as const, label: 'Manhã' },
                { id: 'afternoon' as const, label: 'Tarde' },
                { id: 'both' as const, label: 'Manhã e Tarde' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodFilter(opt.id)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    periodFilter === opt.id
                      ? 'bg-orange-50 border-orange-500 text-orange-700 font-semibold'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Detailed Preview / Review */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                {mode === 'recipes' ? 'Prévia da Receita' : 'Prévia dos Pedidos Diários'}
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-orange-700">
                {previewPages.length} {previewPages.length === 1 ? 'folha' : 'folhas'}
              </span>
            </div>

            {previewPages.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {mode === 'recipes'
                  ? 'Nenhuma receita encontrada para os pedidos neste período. Verifique as datas ou cadastre receitas na aba Receitas.'
                  : 'Nenhum pedido programado ou avulso encontrado neste período.'}
              </p>
            ) : previewData.mode === 'recipes' ? (
              <div className="max-h-64 overflow-y-auto space-y-2.5 pr-0.5">
                {previewData.pages.map((page, pageIdx) => (
                  <div
                    key={page.key}
                    className="bg-white border border-slate-200/80 rounded-lg overflow-hidden"
                  >
                    <div className="px-3 py-1.5 bg-slate-100/80 border-b border-slate-200/70 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <span>
                        Folha {pageIdx + 1} · {formatBrDate(page.date)} ·{' '}
                        {page.period === 'morning' ? 'Manhã' : 'Tarde'}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {page.entries.length}{' '}
                        {page.entries.length === 1 ? 'produto' : 'produtos'}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {page.entries.map((entry) => (
                        <div key={entry.productName} className="p-3 space-y-2">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {entry.productName}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-orange-700">
                              {entry.batchYield !== entry.totalQuantity
                                ? `Pedidos: ${entry.totalQuantity.toLocaleString('pt-BR')} un · Receita para: ${entry.batchYield.toLocaleString('pt-BR')} un`
                                : `Receita para: ${entry.batchYield.toLocaleString('pt-BR')} un`}
                            </span>
                          </div>

                          <div className="border border-slate-200/80 rounded-md overflow-hidden">
                            <table className="w-full text-left border-collapse">
                              <tbody className="divide-y divide-slate-100">
                                {entry.ingredients.map((ing) => (
                                  <tr key={ing.id} className="text-xs">
                                    <td className="py-1.5 px-2.5 font-medium text-slate-700">
                                      {ing.name}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                      {formatCalculatedIngredientQty(ing.quantity)} {ing.unit}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto space-y-2.5 pr-0.5">
                {previewData.pages.map((page, pageIdx) => (
                  <div
                    key={page.key}
                    className="bg-white border border-slate-200/80 rounded-lg overflow-hidden"
                  >
                    <div className="px-3 py-1.5 bg-slate-100/80 border-b border-slate-200/70 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <span>
                        Folha {pageIdx + 1} · {formatBrDate(page.date)} ·{' '}
                        {page.period === 'morning' ? 'Manhã' : 'Tarde'}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {page.items.length}{' '}
                        {page.items.length === 1 ? 'cliente' : 'clientes'}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {page.items.map((item) => (
                        <div
                          key={item.order.id}
                          className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                        >
                          <span className="font-semibold text-slate-800 truncate">
                            {item.company.name}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-600">
                            {item.order.items
                              .map((it: any) => `${it.quantity}x ${it.productName}`)
                              .join(' · ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex flex-wrap justify-end gap-2.5 shrink-0">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={previewPages.length === 0}
            onClick={() => onPrint(mode, startDate, effectiveEndDate, periodFilter)}
            title="Imprimir com cada dia/turno em uma folha separada (Ctrl+P)"
          >
            <PrinterIcon className="h-4 w-4" />
            Imprimir ({previewPages.length} {previewPages.length === 1 ? 'Folha' : 'Folhas'})
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};

interface ScheduledConfirmationProps {
  companies: Company[];
  products: Product[];
  recipes?: Recipe[];
  settings?: SystemSettings;
  onConfirmAllQueue: (data: { drafts: any[]; existing: any[] }) => void;
  onDeleteOrder: (orderId: string, companyId: string) => void;
  onAddManualOrder: (order: Omit<Order, 'id'>, companyId: string) => void;
  period?: 'morning' | 'afternoon';
}

const ScheduledConfirmation: React.FC<ScheduledConfirmationProps> = ({
  companies,
  products,
  recipes = [],
  settings,
  onConfirmAllQueue,
  onDeleteOrder,
  onAddManualOrder,
  period,
}) => {
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [isBulkPrintOpen, setIsBulkPrintOpen] = useState(false);
  const [printJob, setPrintJob] = useState<ProductionPrintData | null>(null);
  const [modalPreviewPrintData, setModalPreviewPrintData] = useState<ProductionPrintData | null>(
    null
  );
  const [isAddingAdHoc, setIsAddingAdHoc] = useState(false);
  const [adHocDefaults, setAdHocDefaults] = useState<{
    date: string;
    period: 'morning' | 'afternoon';
  }>({ date: '', period: 'morning' });
  const [completedExpanded, setCompletedExpanded] = useState(true);

  const getLocalDateString = (offset = 0): string => getLocalDateStr(offset);

  const formatReadableDate = (dateStr: string): string => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
    return dateObj.toLocaleDateString('pt-BR', {
      weekday: 'long',
    });
  };

  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString(0));
  const [selectedPeriod, setSelectedPeriod] = useState<'morning' | 'afternoon'>(
    period || 'morning'
  );
  const [skippedDrafts, setSkippedDrafts] = useState<string[]>(() =>
    getSkippedProductionDrafts()
  );

  const updateSkippedDrafts = (updater: (prev: string[]) => string[]) => {
    setSkippedDrafts((prev) => {
      const next = updater(prev);
      saveSkippedProductionDrafts(next);
      return next;
    });
  };

  useEffect(() => {
    saveSkippedProductionDrafts(skippedDrafts);
  }, [skippedDrafts]);

  const getTodoItemsForPeriod = (dateStr: string, p: 'morning' | 'afternoon') => {
    return getProductionOrdersForDate(companies, dateStr, p, skippedDrafts);
  };

  const selectedDateAll = getTodoItemsForPeriod(selectedDate, selectedPeriod);
  const selectedDatePending = selectedDateAll.filter((x) => !x.isConfirmed);
  const selectedDateConfirmed = selectedDateAll.filter((x) => x.isConfirmed);

  const productionSummary = selectedDatePending.reduce(
    (acc: Record<string, number>, item) => {
      item.order.items.forEach((it: any) => {
        acc[it.productName] = (acc[it.productName] || 0) + it.quantity;
      });
      return acc;
    },
    {}
  );

  const handleConfirmItem = (item: any) => {
    onConfirmAllQueue({
      drafts: item.isDraft
        ? [
            {
              companyId: item.company.id,
              order: {
                ...item.order,
                items: item.order.items.map((it: any) => ({
                  ...it,
                  id: Math.random().toString(),
                })),
              },
            },
          ]
        : [],
      existing: !item.isDraft
        ? [
            {
              companyId: item.company.id,
              orderId: item.order.id,
            },
          ]
        : [],
    });
  };

  const handleUnconfirmItem = (item: any) => {
    if (!item.isConfirmed || item.isDraft) return;
    const skipKey = getDraftSkipKey(item.company.id, item.order.period, item.order.date);
    updateSkippedDrafts((prev) => prev.filter((k) => k !== skipKey));
    onDeleteOrder(item.order.id, item.company.id);

    const targetDay = new Date(item.order.date + 'T12:00:00Z').getUTCDay();
    const hasRecurringConfig = item.company.recurringOrders?.some((r: any) => {
      if (r.period !== item.order.period) return false;
      if (r.recurrence?.type === 'daily') return true;
      if (r.recurrence?.type === 'weekdays') return targetDay >= 1 && targetDay <= 5;
      if (r.recurrence?.type === 'weekends') return targetDay === 0 || targetDay === 6;
      if (r.recurrence?.type === 'custom' && r.recurrence?.daysOfWeek) {
        return r.recurrence.daysOfWeek.includes(targetDay);
      }
      return false;
    });
    if (!hasRecurringConfig) {
      onAddManualOrder(
        {
          date: item.order.date,
          items: item.order.items,
          status: 'pending',
          period: item.order.period,
        },
        item.company.id
      );
    }
  };

  const handleDeleteItem = (item: any) => {
    const skipKey = getDraftSkipKey(item.company.id, item.order.period, item.order.date);
    const otherRealOrders = item.company.orders.filter(
      (o: Order) =>
        !o.isDoorSale &&
        o.date === item.order.date &&
        o.period === item.order.period &&
        o.id !== item.order.id
    );

    if (!item.isDraft) {
      onDeleteOrder(item.order.id, item.company.id);
    }

    if (item.isDraft || otherRealOrders.length === 0) {
      updateSkippedDrafts((prev) => (prev.includes(skipKey) ? prev : [...prev, skipKey]));
    }
  };

  const handleConfirmList = (items: any[]) => {
    const pendings = items.filter((x) => !x.isConfirmed);
    if (pendings.length === 0) return;

    const drafts = pendings
      .filter((i) => i.isDraft)
      .map((d) => ({
        companyId: d.company.id,
        order: {
          ...d.order,
          items: d.order.items.map((it: any) => ({ ...it, id: Math.random().toString() })),
        },
      }));

    const existing = pendings
      .filter((i) => !i.isDraft)
      .map((p) => ({
        companyId: p.company.id,
        orderId: p.order.id,
      }));

    onConfirmAllQueue({ drafts, existing });
  };

  const consolidatePrintItems = (itemsToPrint: any[]) => {
    const groupedMap = new Map<
      string,
      {
        company: Company;
        order: {
          id: string;
          date: string;
          period?: 'morning' | 'afternoon';
          items: { productName: string; quantity: number }[];
        };
      }
    >();

    itemsToPrint.forEach((item) => {
      const normalizedCompanyName = item.company.name.trim().toLowerCase();
      const groupKey = `${normalizedCompanyName}__${item.order.date}__${item.order.period || ''}`;
      const existing = groupedMap.get(groupKey);

      if (!existing) {
        const mergedProducts: { productName: string; quantity: number }[] = [];
        item.order.items.forEach((it: any) => {
          const found = mergedProducts.find((p) => p.productName === it.productName);
          if (found) {
            found.quantity += it.quantity;
          } else {
            mergedProducts.push({
              productName: it.productName,
              quantity: it.quantity,
            });
          }
        });

        groupedMap.set(groupKey, {
          company: item.company,
          order: {
            id: groupKey,
            date: item.order.date,
            period: item.order.period,
            items: mergedProducts,
          },
        });
      } else {
        item.order.items.forEach((it: any) => {
          const found = existing.order.items.find((p) => p.productName === it.productName);
          if (found) {
            found.quantity += it.quantity;
          } else {
            existing.order.items.push({
              productName: it.productName,
              quantity: it.quantity,
            });
          }
        });
      }
    });

    return Array.from(groupedMap.values());
  };

  const normalizeProductName = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  const buildRecipeEntriesForOrders = (ordersForShift: any[]): RecipePrintEntry[] => {
    const totalsByProduct = new Map<string, number>();
    ordersForShift.forEach((item) => {
      item.order.items.forEach((it: any) => {
        const name = (it.productName || '').trim();
        if (!name || !it.quantity || it.quantity <= 0) return;
        totalsByProduct.set(name, (totalsByProduct.get(name) || 0) + it.quantity);
      });
    });

    const entries: RecipePrintEntry[] = [];

    totalsByProduct.forEach((totalQuantity, productName) => {
      const matchedProduct = products.find(
        (p) => normalizeProductName(p.name) === normalizeProductName(productName)
      );
      const matchedRecipe = recipes.find(
        (r) =>
          (matchedProduct && r.productId === matchedProduct.id) ||
          normalizeProductName(r.productName) === normalizeProductName(productName)
      );

      if (!matchedRecipe || !matchedRecipe.yieldQuantity || matchedRecipe.yieldQuantity <= 0) {
        return;
      }

      const rawFactor = totalQuantity / matchedRecipe.yieldQuantity;
      const isFlourKg = (ing: { name: string; unit: IngredientUnit }) =>
        ing.unit === 'kg' && normalizeProductName(ing.name).includes('farinha');

      const primaryFlour = matchedRecipe.ingredients.find(
        (ing) => isFlourKg(ing) && ing.quantity > 0
      );

      let effectiveFactor = rawFactor;
      if (primaryFlour) {
        const rawFlourQty = primaryFlour.quantity * rawFactor;
        const roundedFlourKg = Math.ceil(rawFlourQty - 1e-9);
        effectiveFactor = roundedFlourKg / primaryFlour.quantity;
      }

      entries.push({
        productName: matchedProduct?.name || matchedRecipe.productName || productName,
        totalQuantity,
        yieldQuantity: matchedRecipe.yieldQuantity,
        batchYield: Math.round(matchedRecipe.yieldQuantity * effectiveFactor),
        ingredients: matchedRecipe.ingredients.map((ing) => {
          const scaledQty = ing.quantity * effectiveFactor;
          const finalQty = isFlourKg(ing) ? Math.ceil(scaledQty - 1e-9) : scaledQty;
          return {
            id: ing.id,
            name: ing.name,
            quantity: finalQty,
            unit: ing.unit,
          };
        }),
        notes: matchedRecipe.notes,
      });
    });

    entries.sort((a, b) => a.productName.localeCompare(b.productName));
    return entries;
  };

  const triggerPrint = (itemsToPrint: any[]) => {
    if (itemsToPrint.length === 0) return;
    const consolidatedItems = consolidatePrintItems(itemsToPrint);
    const pageMap = new Map<string, ReceiptPrintPage>();
    consolidatedItems.forEach((it) => {
      const p: 'morning' | 'afternoon' = it.order.period === 'afternoon' ? 'afternoon' : 'morning';
      const key = `${it.order.date}__${p}`;
      const existingPage = pageMap.get(key);
      if (existingPage) {
        existingPage.items.push(it);
      } else {
        pageMap.set(key, {
          key,
          date: it.order.date,
          period: p,
          items: [it],
        });
      }
    });

    const pages = Array.from(pageMap.values());
    if (pages.length === 0) return;

    flushSync(() => {
      setPrintJob({ mode: 'receipts', pages });
    });
    window.print();
  };

  const buildBulkPagesData = (
    mode: 'recipes' | 'receipts',
    startDate: string,
    endDate: string,
    periodFilter: 'morning' | 'afternoon' | 'both'
  ): ProductionPrintData => {
    const dates = getDateRange(startDate, endDate);
    const periods: ('morning' | 'afternoon')[] =
      periodFilter === 'both' ? ['morning', 'afternoon'] : [periodFilter];

    if (mode === 'recipes') {
      const pages: RecipePrintPage[] = [];
      dates.forEach((dateStr) => {
        periods.forEach((p) => {
          const ordersForShift = getTodoItemsForPeriod(dateStr, p);
          if (ordersForShift.length === 0) return;
          const entries = buildRecipeEntriesForOrders(ordersForShift);
          if (entries.length === 0) return;
          pages.push({
            key: `${dateStr}__${p}`,
            date: dateStr,
            period: p,
            entries,
          });
        });
      });
      return { mode: 'recipes' as const, pages };
    } else {
      const pages: ReceiptPrintPage[] = [];
      dates.forEach((dateStr) => {
        periods.forEach((p) => {
          const ordersForShift = getTodoItemsForPeriod(dateStr, p);
          if (ordersForShift.length === 0) return;
          const consolidated = consolidatePrintItems(ordersForShift);
          if (consolidated.length === 0) return;
          pages.push({
            key: `${dateStr}__${p}`,
            date: dateStr,
            period: p,
            items: consolidated,
          });
        });
      });
      return { mode: 'receipts' as const, pages };
    }
  };

  const handleBulkPrint = (
    mode: 'recipes' | 'receipts',
    startDate: string,
    endDate: string,
    periodFilter: 'morning' | 'afternoon' | 'both'
  ) => {
    const result = buildBulkPagesData(mode, startDate, endDate, periodFilter);
    if (result.pages.length === 0) return;

    flushSync(() => {
      setPrintJob(result);
      setIsBulkPrintOpen(false);
    });
    window.print();
  };

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintJob(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const defaultDayPrintData: ProductionPrintData | null =
    selectedDateAll.length > 0
      ? {
          mode: 'receipts',
          pages: [
            {
              key: `${selectedDate}__${selectedPeriod}`,
              date: selectedDate,
              period: selectedPeriod,
              items: consolidatePrintItems(selectedDateAll),
            },
          ],
        }
      : null;

  const activePrintData: ProductionPrintData | null =
    printJob ?? (isBulkPrintOpen ? modalPreviewPrintData : null) ?? defaultDayPrintData;

  const hasActivePrintPages = Boolean(activePrintData && activePrintData.pages.length > 0);

  useEffect(() => {
    if (hasActivePrintPages) {
      document.body.classList.add('has-production-print-sheet');
    } else {
      document.body.classList.remove('has-production-print-sheet');
    }
    return () => {
      document.body.classList.remove('has-production-print-sheet');
    };
  }, [hasActivePrintPages]);

  const bakeryPrintName =
    settings?.companyName && settings.companyName !== 'Engenho do Pão'
      ? settings.companyName
      : 'Padaria Engenho do Pão Ltda';
  const bakeryPrintPhone =
    settings?.phone && settings.phone !== '(11) 99999-9999' ? settings.phone : '3024-6819';

  const handlePrintIndividual = (item: any) => {
    const normalizedName = item.company.name.trim().toLowerCase();
    const sameClientItems = selectedDateAll.filter(
      (x) =>
        (x.company.id === item.company.id ||
          x.company.name.trim().toLowerCase() === normalizedName) &&
        x.order.date === item.order.date &&
        x.order.period === item.order.period
    );
    triggerPrint(sameClientItems.length > 0 ? sameClientItems : [item]);
  };

  const handleSaveEdit = (newItems: any[]) => {
    if (!editingItem) return;

    const itemsWithPrices = newItems.map((item) => {
      const product = products.find((p) => p.name === item.productName);
      const setting = editingItem.company.productSettings?.find(
        (s: any) => s.productId === product?.id
      );
      const priceUnit = getSettingPriceUnit(setting, product);
      return {
        ...item,
        id: Math.random().toString(),
        price: getEffectiveOrderUnitPrice(setting, product),
        billedByWeight: priceUnit === 'KG',
        kgPrice: priceUnit === 'KG' ? setting?.price || 0 : undefined,
        gramsPerUnit: getProductGramsPerUnit(product),
      };
    });

    if (!editingItem.isDraft) {
      onDeleteOrder(editingItem.order.id, editingItem.company.id);
    }

    onAddManualOrder(
      {
        date: editingItem.order.date,
        items: itemsWithPrices,
        status: 'pending',
        period: editingItem.order.period,
      },
      editingItem.company.id
    );

    setEditingItem(null);
  };

  const handleSaveAdHoc = (
    companyId: string,
    items: any[],
    p: 'morning' | 'afternoon',
    date: string
  ) => {
    const skipKey = getDraftSkipKey(companyId, p, date);
    updateSkippedDrafts((prev) => prev.filter((k) => k !== skipKey));
    onAddManualOrder(
      {
        date,
        items,
        status: 'pending',
        period: p,
      },
      companyId
    );
    setIsAddingAdHoc(false);
  };

  const handleOpenAdHoc = (date: string, p: 'morning' | 'afternoon') => {
    setAdHocDefaults({ date, period: p });
    setIsAddingAdHoc(true);
  };

  return (
    <>
      <div className="space-y-6 animate-fade-in no-print">
        {editingItem && (
          <EditOrderModal
            order={editingItem}
            products={products}
            onSave={handleSaveEdit}
            onClose={() => setEditingItem(null)}
          />
        )}

        {isAddingAdHoc && (
          <LaunchAdHocOrderModal
            companies={companies}
            products={products}
            onSave={handleSaveAdHoc}
            onClose={() => setIsAddingAdHoc(false)}
            defaultDate={adHocDefaults.date}
            defaultPeriod={adHocDefaults.period}
          />
        )}

        {isBulkPrintOpen && (
          <BulkPrintModal
            defaultStartDate={selectedDate}
            defaultPeriod={selectedPeriod}
            buildPages={buildBulkPagesData}
            onSyncPreview={setModalPreviewPrintData}
            onPrint={handleBulkPrint}
            onClose={() => setIsBulkPrintOpen(false)}
          />
        )}

        {/* Unified Toolbar + Underline Shift Tabs */}
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 shrink-0">
                <CalendarDaysIcon className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-800 outline-none cursor-pointer"
                />
              </div>

              <span className="text-xs text-slate-500 capitalize whitespace-nowrap">
                {formatReadableDate(selectedDate)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 overflow-x-auto">
              <Button
                variant="secondary"
                className="px-3 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={() => setIsBulkPrintOpen(true)}
                title="Imprimir receitas ou pedidos diários"
              >
                <PrinterIcon className="h-4 w-4 shrink-0" />
                Imprimir
              </Button>

              <Button
                variant="secondary"
                className="px-3 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={() => handleOpenAdHoc(selectedDate, selectedPeriod)}
              >
                <PlusIcon className="h-4 w-4 shrink-0" />
                Adicionar Pedido
              </Button>

              <Button
                className="px-3.5 py-2 text-xs whitespace-nowrap shrink-0 sm:ml-1"
                onClick={() => handleConfirmList(selectedDatePending)}
                disabled={selectedDatePending.length === 0}
              >
                <CheckCircleIcon className="h-4 w-4 shrink-0" />
                Confirmar Tudo
              </Button>
            </div>
          </div>

          <nav
            aria-label="Turno de produção"
            className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setSelectedPeriod('morning')}
              className={`inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                selectedPeriod === 'morning'
                  ? 'border-orange-600 text-orange-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              <SunIcon className="h-4 w-4" />
              <span>Turno da Manhã</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedPeriod('afternoon')}
              className={`inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                selectedPeriod === 'afternoon'
                  ? 'border-orange-600 text-orange-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              <MoonIcon className="h-4 w-4" />
              <span>Turno da Tarde</span>
            </button>
          </nav>
        </div>

        {/* Production Summary Strip */}
        {Object.keys(productionSummary).length > 0 && (
          <div className="bg-white border border-slate-200/80 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
              Total para produção
            </span>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {(Object.entries(productionSummary) as [string, number][]).map(([name, qty]) => (
                <div key={name} className="flex items-baseline gap-1.5">
                  <span className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                    {qty}
                  </span>
                  <span className="text-xs text-slate-600">{name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pending Queue */}
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
            <h3 className="text-xs font-semibold text-slate-700">
              Pendentes de Confirmação ({selectedDatePending.length})
            </h3>
            <span className="text-xs text-slate-400">
              {selectedPeriod === 'morning' ? 'Turno da Manhã' : 'Turno da Tarde'}
            </span>
          </div>

          {selectedDatePending.length === 0 ? (
            <div className="p-12 text-center">
              <CheckCircleIcon className="h-9 w-9 text-emerald-500/40 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">
                Nenhuma entrega pendente neste turno
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Todos os pedidos programados já foram confirmados ou não há recorrência para esta data.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {selectedDatePending.map((item) => (
                <div
                  key={item.order.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleConfirmItem(item)}
                      className="h-5 w-5 rounded-full border border-slate-300 flex items-center justify-center hover:border-emerald-600 hover:bg-emerald-50 transition-colors text-transparent hover:text-emerald-600 cursor-pointer shrink-0"
                      title="Confirmar entrega"
                    >
                      <CheckCircleIcon className="h-4 w-4" />
                    </button>

                    <Avatar src={item.company.logoUrl} name={item.company.name} size="sm" />

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {item.company.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5 font-mono tabular-nums">
                        {item.order.items
                          .map((it: any) => `${it.quantity}x ${it.productName}`)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 ml-8 sm:ml-0 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePrintIndividual(item)}
                      className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      title="Imprimir notinha"
                    >
                      <PrinterIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingItem(item)}
                      className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      title="Editar quantidades"
                    >
                      <PencilSquareIcon className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="Excluir pedido"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Confirmed Section */}
          {selectedDateConfirmed.length > 0 && (
            <div className="border-t border-slate-200 bg-slate-50/40">
              <button
                type="button"
                onClick={() => setCompletedExpanded(!completedExpanded)}
                className="w-full px-5 py-3 flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <span>Confirmados ({selectedDateConfirmed.length})</span>
                <span>{completedExpanded ? 'Ocultar' : 'Mostrar'}</span>
              </button>

              {completedExpanded && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 bg-white">
                  {selectedDateConfirmed.map((item) => (
                    <div
                      key={item.order.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 opacity-70 hover:opacity-100 transition-opacity"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleUnconfirmItem(item)}
                          className="h-5 w-5 rounded-full text-emerald-600 bg-emerald-50 flex items-center justify-center hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer shrink-0"
                          title="Reverter confirmação"
                        >
                          <CheckCircleIcon className="h-4 w-4" />
                        </button>
                        <Avatar src={item.company.logoUrl} name={item.company.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-500 line-through truncate">
                            {item.company.name}
                          </p>
                          <p className="text-xs text-slate-400 line-through truncate font-mono tabular-nums">
                            {item.order.items
                              .map((it: any) => `${it.quantity}x ${it.productName}`)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handlePrintIndividual(item)}
                        className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
                        title="Reimprimir notinha"
                      >
                        <PrinterIcon className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {hasActivePrintPages &&
        activePrintData &&
        createPortal(
          <div className="hidden production-print-sheet">
            {activePrintData.mode === 'receipts'
              ? activePrintData.pages.map((page) => (
                  <section key={page.key} className="production-print-page">
                    {chunkPairs(page.items).map((pair, rowIdx) => (
                      <div key={rowIdx} className="production-print-row">
                        {pair.map((item, slotIdx) => {
                          const readableDate = formatBrDateShort(item.order.date);
                          const periodLabel =
                            item.order.period === 'afternoon' ? 'TARDE' : 'MANHÃ';
                          return (
                            <div
                              key={item.order.id}
                              className={`production-print-slot ${
                                slotIdx === 0 ? 'production-print-slot-left' : ''
                              }`}
                            >
                              <table className="w-full border-collapse border-[1.5px] border-black table-fixed text-black">
                                <tbody>
                                  <tr>
                                    <th
                                      colSpan={2}
                                      className="border border-black px-1.5 py-1 text-[13px] font-bold text-center"
                                    >
                                      {bakeryPrintName}
                                    </th>
                                  </tr>
                                  <tr>
                                    <td className="w-[30%] border border-black px-1.5 py-1 text-[11.5px]">
                                      Telefone
                                    </td>
                                    <td className="w-[70%] border border-black px-1.5 py-1 text-[11.5px]">
                                      {bakeryPrintPhone}
                                    </td>
                                  </tr>
                                  <tr>
                                    <td className="w-[30%] border border-black px-1.5 py-1 text-[11.5px]">
                                      Cliente
                                    </td>
                                    <td className="w-[70%] border border-black px-1.5 py-1 text-[12.5px] font-bold text-center uppercase break-words">
                                      {item.company.name}
                                    </td>
                                  </tr>
                                  <tr>
                                    <td className="w-[30%] border border-black px-1.5 py-1 text-[11.5px]">
                                      Data
                                    </td>
                                    <td className="w-[70%] border border-black px-1.5 py-1 text-[11.5px] font-bold text-center">
                                      {readableDate} · {periodLabel}
                                    </td>
                                  </tr>
                                  <tr>
                                    <td
                                      colSpan={2}
                                      className="border border-black px-1.5 py-1 text-[12.5px] font-bold text-center"
                                    >
                                      Descrição
                                    </td>
                                  </tr>
                                  <tr>
                                    <td className="w-[30%] border border-black px-1.5 py-1 text-[11.5px] text-center">
                                      Quant.
                                    </td>
                                    <td className="w-[70%] border border-black px-1.5 py-1 text-[11.5px] text-center">
                                      Produto
                                    </td>
                                  </tr>
                                  {item.order.items.map((it: any, i: number) => (
                                    <tr key={i}>
                                      <td className="w-[30%] border border-black px-1.5 py-1 text-[11.5px] font-bold text-right">
                                        {it.quantity}
                                      </td>
                                      <td className="w-[70%] border border-black px-1.5 py-1 text-[11.5px] break-words">
                                        {it.productName}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </section>
                ))
              : activePrintData.pages.map((page) => {
                  const readableDate = formatBrDateShort(page.date);
                  const periodLabel = page.period === 'afternoon' ? 'TARDE' : 'MANHÃ';
                  return (
                    <section key={page.key} className="production-print-page">
                      <div className="w-full border-b-[1.5px] border-black pb-1 mb-4 flex justify-between items-baseline text-[12px] font-bold text-black">
                        <span>RECEITA DE PRODUÇÃO</span>
                        <span>
                          {readableDate} · {periodLabel}
                        </span>
                      </div>

                      {chunkPairs(page.entries).map((pair, rowIdx) => (
                        <div key={rowIdx} className="production-print-row">
                          {pair.map((entry, slotIdx) => {
                            const qtyText =
                              entry.batchYield !== entry.totalQuantity
                                ? `Pedidos: ${entry.totalQuantity.toLocaleString('pt-BR')} un · Receita para: ${entry.batchYield.toLocaleString('pt-BR')} un`
                                : `Receita para: ${entry.batchYield.toLocaleString('pt-BR')} un`;

                            return (
                              <div
                                key={entry.productName}
                                className={`production-print-slot ${
                                  slotIdx === 0 ? 'production-print-slot-left' : ''
                                }`}
                              >
                                <table className="w-full border-collapse border-[1.5px] border-black table-fixed text-black">
                                  <thead>
                                    <tr>
                                      <th
                                        colSpan={2}
                                        className="border border-black px-2 py-2 text-center"
                                      >
                                        <div className="text-[16px] font-bold uppercase leading-tight">
                                          {entry.productName}
                                        </div>
                                        <div className="text-[10px] font-normal mt-0.5">
                                          {readableDate} · {periodLabel}
                                        </div>
                                        <div className="text-[10.5px] font-bold mt-0.5">
                                          {qtyText}
                                        </div>
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {entry.ingredients.map((ing) => (
                                      <tr key={ing.id}>
                                        <td className="w-[58%] border border-black px-2 py-1.5 text-[12.5px] font-bold uppercase text-left break-words">
                                          {ing.name}
                                        </td>
                                        <td className="w-[42%] border border-black px-2 py-1.5 text-[12.5px] font-bold text-right whitespace-nowrap">
                                          {formatCalculatedIngredientQty(ing.quantity)} {ing.unit}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                {entry.notes && (
                                  <p className="mt-1 text-[10px] text-black leading-snug">
                                    Obs: {entry.notes}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </section>
                  );
                })}
          </div>,
          document.body
        )}
    </>
  );
};

export default ScheduledConfirmation;
