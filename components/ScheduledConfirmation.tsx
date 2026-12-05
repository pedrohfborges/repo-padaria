import React, { useState, useEffect } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Company, IngredientUnit, Order, OrderItem, Product, Recipe, SystemSettings } from '../types';
import Button from './common/Button';
import Avatar from './common/Avatar';
import SaveSuccessPopup from './common/SaveSuccessPopup';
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
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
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
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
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

type ProductionPrintJob =
  | { type: 'receipts'; items: any[]; id: number }
  | {
      type: 'recipes';
      id: number;
      date: string;
      period: 'morning' | 'afternoon';
      entries: RecipePrintEntry[];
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
  const [printJob, setPrintJob] = useState<ProductionPrintJob | null>(null);
  const [recipePrintNotice, setRecipePrintNotice] = useState<string | null>(null);
  const [isAddingAdHoc, setIsAddingAdHoc] = useState(false);
  const [adHocDefaults, setAdHocDefaults] = useState<{
    date: string;
    period: 'morning' | 'afternoon';
  }>({ date: '', period: 'morning' });
  const [completedExpanded, setCompletedExpanded] = useState(true);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintJob(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  const getLocalDateString = (offset = 0): string => getLocalDateStr(offset);

  const formatReadableDate = (dateStr: string): string => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
    return dateObj.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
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

  const triggerPrint = (itemsToPrint: any[]) => {
    if (itemsToPrint.length === 0) return;
    const consolidatedItems = consolidatePrintItems(itemsToPrint);
    flushSync(() => {
      setPrintJob({
        type: 'receipts',
        id: Date.now(),
        items: consolidatedItems,
      });
    });
    window.focus();
    window.print();
  };

  const handlePrintDailyRecipes = () => {
    if (selectedDateAll.length === 0) return;

    const totalsByProduct = new Map<string, number>();
    selectedDateAll.forEach((item) => {
      item.order.items.forEach((it: any) => {
        const name = (it.productName || '').trim();
        if (!name || !it.quantity || it.quantity <= 0) return;
        totalsByProduct.set(name, (totalsByProduct.get(name) || 0) + it.quantity);
      });
    });

    const normalizeName = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    const entries: RecipePrintEntry[] = [];

    totalsByProduct.forEach((totalQuantity, productName) => {
      const matchedProduct = products.find(
        (p) => normalizeName(p.name) === normalizeName(productName)
      );
      const matchedRecipe = recipes.find(
        (r) =>
          (matchedProduct && r.productId === matchedProduct.id) ||
          normalizeName(r.productName) === normalizeName(productName)
      );

      if (!matchedRecipe || !matchedRecipe.yieldQuantity || matchedRecipe.yieldQuantity <= 0) {
        return;
      }

      const rawFactor = totalQuantity / matchedRecipe.yieldQuantity;
      const isFlourKg = (ing: { name: string; unit: IngredientUnit }) =>
        ing.unit === 'kg' && normalizeName(ing.name).includes('farinha');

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

    if (entries.length === 0) {
      setRecipePrintNotice(
        'Nenhum produto deste turno possui receita cadastrada. Cadastre as receitas na aba Receitas.'
      );
      return;
    }

    entries.sort((a, b) => a.productName.localeCompare(b.productName));

    flushSync(() => {
      setPrintJob({
        type: 'recipes',
        id: Date.now(),
        date: selectedDate,
        period: selectedPeriod,
        entries,
      });
    });
    window.focus();
    window.print();
  };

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

  const handlePrintColumn = (columnItems: any[]) => {
    triggerPrint(columnItems);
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

  const formatReadableDatePrint = (dateStr: string) => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
  };

  const totalCount = selectedDatePending.length + selectedDateConfirmed.length;

  return (
    <>
      <div className="space-y-6 animate-fade-in no-print">
        <SaveSuccessPopup
          variant="error"
          title="Receita não encontrada"
          message={recipePrintNotice}
          onClose={() => setRecipePrintNotice(null)}
        />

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

              <span className="text-xs text-slate-500 capitalize truncate">
                {formatReadableDate(selectedDate)}
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono tabular-nums font-medium text-slate-700">
                  {selectedDatePending.length} pendente(s)
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 overflow-x-auto">
              <Button
                variant="secondary"
                className="px-3 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={() => handleOpenAdHoc(selectedDate, selectedPeriod)}
              >
                <PlusIcon className="h-4 w-4 shrink-0" />
                Adicionar Pedido
              </Button>

              <Button
                variant="secondary"
                className="px-3 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={handlePrintDailyRecipes}
                disabled={totalCount === 0}
                title="Imprimir receita calculada para a produção deste turno"
              >
                <BookOpenIcon className="h-4 w-4 shrink-0" />
                Imprimir Receita
              </Button>

              <Button
                variant="secondary"
                className="px-3 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={() =>
                  handlePrintColumn(selectedDatePending.concat(selectedDateConfirmed))
                }
                disabled={totalCount === 0}
                title="Imprimir notinhas de todos os pedidos deste turno"
              >
                <PrinterIcon className="h-4 w-4 shrink-0" />
                Imprimir Notinhas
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

      {/* Print Layout (2-Column Receipt Cards Grid for A4) */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          .production-print-sheet {
            display: none;
          }
          @media print {
            @page {
              size: A4 portrait;
              margin: 10mm;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #000000 !important;
              overflow: visible !important;
              height: auto !important;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            #root, main, .flex-1, .overflow-y-auto {
              overflow: visible !important;
              height: auto !important;
              display: block !important;
              background: #ffffff !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            .no-print {
              display: none !important;
            }
            .production-print-sheet {
              display: block !important;
              width: 100% !important;
              background: #ffffff !important;
              color: #000000 !important;
            }
            .print-receipt-grid {
              display: flex !important;
              flex-wrap: wrap !important;
              justify-content: space-between !important;
              align-items: flex-start !important;
              width: 100% !important;
            }
            .print-receipt-card {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
              width: 48.5% !important;
              margin-bottom: 7mm !important;
              background: #ffffff !important;
              box-sizing: border-box !important;
            }
            .print-recipe-grid {
              display: flex !important;
              flex-wrap: wrap !important;
              justify-content: space-between !important;
              align-items: flex-start !important;
              width: 100% !important;
            }
            .print-recipe-card {
              break-inside: avoid !important;
              page-break-inside: avoid !important;
              width: 48% !important;
              margin-bottom: 10mm !important;
              background: #ffffff !important;
              box-sizing: border-box !important;
            }
          }
        `,
        }}
      />
      <div className="production-print-sheet">
        {printJob?.type === 'recipes' && (
          <div style={{ fontFamily: 'Arial, Helvetica, sans-serif', color: '#000' }}>
            <div
              style={{
                fontSize: '10pt',
                fontWeight: 700,
                marginBottom: '6mm',
                paddingBottom: '2mm',
                borderBottom: '1px solid #000',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>RECEITA DE PRODUÇÃO</span>
              <span>
                {formatReadableDatePrint(printJob.date)} ·{' '}
                {printJob.period === 'morning' ? 'MANHÃ' : 'TARDE'}
              </span>
            </div>

            <div className="print-recipe-grid">
              {printJob.entries.map((entry) => (
                <div key={entry.productName} className="print-recipe-card">
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      border: '1.5px solid #000',
                    }}
                  >
                    <thead>
                      <tr>
                        <th
                          colSpan={2}
                          style={{
                            border: '1.5px solid #000',
                            padding: '6px 8px',
                            textAlign: 'center',
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 800,
                              fontSize: '17pt',
                              lineHeight: 1.15,
                              letterSpacing: '0.02em',
                            }}
                          >
                            {entry.productName.toUpperCase()}
                          </div>
                          <div
                            style={{
                              fontSize: '9.5pt',
                              fontWeight: 600,
                              marginTop: '2px',
                            }}
                          >
                            {formatReadableDatePrint(printJob.date)} ·{' '}
                            {printJob.period === 'morning' ? 'MANHÃ' : 'TARDE'}
                          </div>
                          <div
                            style={{
                              fontSize: '9.5pt',
                              fontWeight: 700,
                              marginTop: '2px',
                            }}
                          >
                            {entry.batchYield !== entry.totalQuantity
                              ? `Pedidos: ${entry.totalQuantity.toLocaleString('pt-BR')} un · Receita para: ${entry.batchYield.toLocaleString('pt-BR')} un`
                              : `Receita para: ${entry.batchYield.toLocaleString('pt-BR')} un`}
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {entry.ingredients.map((ing) => (
                        <tr key={ing.id}>
                          <td
                            style={{
                              width: '58%',
                              border: '1.5px solid #000',
                              padding: '5px 8px',
                              fontWeight: 700,
                              fontSize: '13pt',
                              textAlign: 'left',
                              wordBreak: 'break-word',
                            }}
                          >
                            {ing.name.toUpperCase()}
                          </td>
                          <td
                            style={{
                              width: '42%',
                              border: '1.5px solid #000',
                              padding: '5px 8px',
                              fontWeight: 700,
                              fontSize: '13pt',
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {formatCalculatedIngredientQty(ing.quantity)}{' '}
                            <span style={{ fontSize: '10pt', fontWeight: 600 }}>{ing.unit}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {entry.notes && (
                    <div
                      style={{
                        marginTop: '4px',
                        fontSize: '9pt',
                        lineHeight: 1.3,
                      }}
                    >
                      <strong>Obs:</strong> {entry.notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {printJob?.type === 'receipts' && (
          <div className="print-receipt-grid">
            {printJob.items.map((item) => {
            const readableDateStr = formatReadableDatePrint(item.order.date);
            const bakeryName =
              settings?.companyName && settings.companyName !== 'Engenho do Pão'
                ? settings.companyName
                : 'Padaria Engenho do Pão Ltda';
            const bakeryPhone =
              settings?.phone && settings.phone !== '(11) 99999-9999'
                ? settings.phone
                : '3024-6819';

            return (
              <div key={item.order.id} className="print-receipt-card">
                <div
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    border: '2px solid #000',
                    fontFamily: 'Arial, Helvetica, sans-serif',
                    color: '#000',
                    fontSize: '10pt',
                    lineHeight: 1.35,
                    backgroundColor: '#fff',
                  }}
                >
                  {/* Header: Padaria */}
                  <div
                    style={{
                      borderBottom: '1.5px solid #000',
                      padding: '4px 6px',
                      textAlign: 'center',
                      fontWeight: 700,
                      fontSize: '11pt',
                    }}
                  >
                    {bakeryName}
                  </div>

                  {/* Telefone */}
                  <div
                    style={{
                      display: 'flex',
                      width: '100%',
                      boxSizing: 'border-box',
                      borderBottom: '1.5px solid #000',
                    }}
                  >
                    <div
                      style={{
                        width: '30%',
                        flexShrink: 0,
                        borderRight: '1.5px solid #000',
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Telefone
                    </div>
                    <div
                      style={{
                        width: '70%',
                        flex: 1,
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                        minWidth: 0,
                      }}
                    >
                      {bakeryPhone}
                    </div>
                  </div>

                  {/* Cliente */}
                  <div
                    style={{
                      display: 'flex',
                      width: '100%',
                      boxSizing: 'border-box',
                      borderBottom: '1.5px solid #000',
                    }}
                  >
                    <div
                      style={{
                        width: '30%',
                        flexShrink: 0,
                        borderRight: '1.5px solid #000',
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                      }}
                    >
                      Cliente
                    </div>
                    <div
                      style={{
                        width: '70%',
                        flex: 1,
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                        textAlign: 'center',
                        fontWeight: 700,
                        fontSize: '10.5pt',
                        minWidth: 0,
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.company.name.toUpperCase()}
                    </div>
                  </div>

                  {/* Data */}
                  <div
                    style={{
                      display: 'flex',
                      width: '100%',
                      boxSizing: 'border-box',
                      borderBottom: '1.5px solid #000',
                    }}
                  >
                    <div
                      style={{
                        width: '30%',
                        flexShrink: 0,
                        borderRight: '1.5px solid #000',
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                      }}
                    >
                      Data
                    </div>
                    <div
                      style={{
                        width: '70%',
                        flex: 1,
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                        textAlign: 'center',
                        fontWeight: 700,
                        minWidth: 0,
                      }}
                    >
                      {readableDateStr} · {item.order.period === 'morning' ? 'MANHÃ' : 'TARDE'}
                    </div>
                  </div>

                  {/* Descrição */}
                  <div
                    style={{
                      borderBottom: '1.5px solid #000',
                      padding: '3px 6px',
                      textAlign: 'center',
                      fontWeight: 700,
                      fontSize: '10.5pt',
                    }}
                  >
                    Descrição
                  </div>

                  {/* Quant. | Produto */}
                  <div
                    style={{
                      display: 'flex',
                      width: '100%',
                      boxSizing: 'border-box',
                      borderBottom: '1.5px solid #000',
                    }}
                  >
                    <div
                      style={{
                        width: '30%',
                        flexShrink: 0,
                        borderRight: '1.5px solid #000',
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                        textAlign: 'center',
                      }}
                    >
                      Quant.
                    </div>
                    <div
                      style={{
                        width: '70%',
                        flex: 1,
                        padding: '3px 6px',
                        boxSizing: 'border-box',
                        textAlign: 'center',
                        minWidth: 0,
                      }}
                    >
                      Produto
                    </div>
                  </div>

                  {/* Itens */}
                  {item.order.items.map((it: any, idx: number) => {
                    const isLast = idx === item.order.items.length - 1;
                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          width: '100%',
                          boxSizing: 'border-box',
                          borderBottom: isLast ? 'none' : '1.5px solid #000',
                        }}
                      >
                        <div
                          style={{
                            width: '30%',
                            flexShrink: 0,
                            borderRight: '1.5px solid #000',
                            padding: '3px 6px',
                            boxSizing: 'border-box',
                            textAlign: 'right',
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {it.quantity}
                        </div>
                        <div
                          style={{
                            width: '70%',
                            flex: 1,
                            padding: '3px 6px',
                            boxSizing: 'border-box',
                            textAlign: 'left',
                            fontWeight: 500,
                            minWidth: 0,
                            wordBreak: 'break-word',
                          }}
                        >
                          {it.productName}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          </div>
        )}
      </div>
    </>
  );
};

export default ScheduledConfirmation;
