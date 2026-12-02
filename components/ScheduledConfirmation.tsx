import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Company, OrderItem, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  getLocalDateString,
  getProductionOrdersForDate,
  QueueItem,
} from '../src/services/orderService';
import {
  getEffectiveOrderUnitPrice,
  getProductGramsPerUnit,
  getSettingPriceUnit,
} from '../src/lib/pricing';
import {
  CheckCircleIcon,
  PencilIcon,
  TrashIcon,
  PlusIcon,
  SunIcon,
  MoonIcon,
  PrinterIcon,
  XMarkIcon,
  ArrowPathIcon,
} from './Icons';

interface ScheduledConfirmationProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  skippedDrafts: string[];
  onConfirmOrder: (
    companyId: string,
    items: OrderItem[],
    date: string,
    period: 'morning' | 'afternoon',
    existingOrderId?: string
  ) => void;
  onUnconfirmOrder: (companyId: string, orderId: string) => void;
  onDeleteOrder: (
    companyId: string,
    orderId: string,
    period: 'morning' | 'afternoon',
    date: string,
    isDraft: boolean
  ) => void;
}

const ScheduledConfirmation: React.FC<ScheduledConfirmationProps> = ({
  companies,
  products,
  settings,
  skippedDrafts,
  onConfirmOrder,
  onUnconfirmOrder,
  onDeleteOrder,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateString(0));
  const [selectedPeriod, setSelectedPeriod] = useState<'morning' | 'afternoon'>('morning');
  const [editingItem, setEditingItem] = useState<QueueItem | null>(null);
  const [editItems, setEditItems] = useState<{ productName: string; quantity: number }[]>([]);

  const [isAdhocOpen, setIsAdhocOpen] = useState(false);
  const [adhocCompanyId, setAdhocCompanyId] = useState('');
  const [adhocItems, setAdhocItems] = useState<{ productName: string; quantity: number }[]>([
    { productName: '', quantity: 10 },
  ]);

  const queue = useMemo(
    () =>
      getProductionOrdersForDate(
        companies,
        selectedDate,
        selectedPeriod,
        skippedDrafts
      ),
    [companies, selectedDate, selectedPeriod, skippedDrafts]
  );

  const buildOrderItemsWithSnapshots = (
    company: Company,
    rawItems: { productName: string; quantity: number }[]
  ): OrderItem[] => {
    return rawItems
      .filter((it) => it.productName && it.quantity > 0)
      .map((it, idx) => {
        const prod = products.find((p) => p.name === it.productName);
        const setting = prod
          ? company.productSettings?.find((s) => s.productId === prod.id)
          : undefined;
        const unitPrice = getEffectiveOrderUnitPrice(setting, prod);
        const priceUnit = getSettingPriceUnit(setting, prod);
        const grams = getProductGramsPerUnit(prod);

        return {
          id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          productName: it.productName,
          quantity: it.quantity,
          price: Number(unitPrice.toFixed(4)),
          billedByWeight: priceUnit === 'KG',
          kgPrice: priceUnit === 'KG' ? setting?.price || 0 : undefined,
          gramsPerUnit: grams,
        };
      });
  };

  const productionTotals = useMemo(() => {
    const map = new Map<string, { units: number; kg: number }>();
    queue.forEach(({ order }) => {
      order.items.forEach((it) => {
        const prod = products.find((p) => p.name === it.productName);
        const grams = getProductGramsPerUnit(prod);
        const curr = map.get(it.productName) || { units: 0, kg: 0 };
        curr.units += it.quantity;
        curr.kg += (it.quantity * grams) / 1000;
        map.set(it.productName, curr);
      });
    });
    return Array.from(map.entries()).map(([productName, totals]) => ({
      productName,
      ...totals,
    }));
  }, [queue, products]);

  const confirmedCount = queue.filter((q) => q.isConfirmed).length;

  const handleOpenEdit = (q: QueueItem) => {
    setEditingItem(q);
    setEditItems(
      q.order.items.map((it) => ({
        productName: it.productName,
        quantity: it.quantity,
      }))
    );
  };

  const handleSaveEditAndConfirm = () => {
    if (!editingItem) return;
    const finalized = buildOrderItemsWithSnapshots(editingItem.company, editItems);
    if (finalized.length === 0) return;
    onConfirmOrder(
      editingItem.company.id,
      finalized,
      selectedDate,
      selectedPeriod,
      editingItem.isDraft ? undefined : editingItem.order.id
    );
    setEditingItem(null);
  };

  const handleOpenAdhoc = () => {
    const firstClient = companies.find((c) => c.type === 'PJ') || companies[0];
    const firstProd = products[0]?.name || '';
    setAdhocCompanyId(firstClient?.id || '');
    setAdhocItems([{ productName: firstProd, quantity: 10 }]);
    setIsAdhocOpen(true);
  };

  const handleSaveAdhoc = (e: React.FormEvent) => {
    e.preventDefault();
    const company = companies.find((c) => c.id === adhocCompanyId);
    if (!company) return;
    const finalized = buildOrderItemsWithSnapshots(company, adhocItems);
    if (finalized.length === 0) return;
    onConfirmOrder(company.id, finalized, selectedDate, selectedPeriod);
    setIsAdhocOpen(false);
  };

  const handleConfirmAllDrafts = () => {
    queue
      .filter((q) => !q.isConfirmed)
      .forEach((q) => {
        const finalized = buildOrderItemsWithSnapshots(q.company, q.order.items);
        if (finalized.length > 0) {
          onConfirmOrder(
            q.company.id,
            finalized,
            selectedDate,
            selectedPeriod,
            q.isDraft ? undefined : q.order.id
          );
        }
      });
  };

  const formattedDate = new Date(selectedDate + 'T12:00:00Z').toLocaleDateString(
    'pt-BR',
    { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="print:hidden space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Produção & Recorrência
            </h2>
            <p className="text-sm text-slate-500">
              Confira os pedidos programados, ajuste quantidades e confirme o lote do turno.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={handleOpenAdhoc}>
              <PlusIcon className="h-4 w-4" />
              Pedido Avulso
            </Button>
            <Button variant="secondary" onClick={() => window.print()}>
              <PrinterIcon className="h-4 w-4" />
              Imprimir Comprovantes (A4)
            </Button>
            {queue.some((q) => !q.isConfirmed) && (
              <Button onClick={handleConfirmAllDrafts}>
                <CheckCircleIcon className="h-4 w-4" />
                Confirmar Todos ({queue.length - confirmedCount})
              </Button>
            )}
          </div>
        </div>

        <Card className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(getLocalDateString(0))}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  selectedDate === getLocalDateString(0)
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(getLocalDateString(1))}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  selectedDate === getLocalDateString(1)
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Amanhã
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:border-orange-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedPeriod('morning')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  selectedPeriod === 'morning'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <SunIcon className="h-4 w-4 text-amber-400" />
                Manhã
              </button>
              <button
                type="button"
                onClick={() => setSelectedPeriod('afternoon')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  selectedPeriod === 'afternoon'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <MoonIcon className="h-4 w-4 text-indigo-400" />
                Tarde
              </button>
            </div>
          </div>
        </Card>

        {productionTotals.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Resumo de Produção — {formattedDate} ({selectedPeriod === 'morning' ? 'Manhã' : 'Tarde'})
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                {confirmedCount}/{queue.length} confirmados
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {productionTotals.map((tot) => (
                <div
                  key={tot.productName}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200/80"
                >
                  <p className="text-xs font-medium text-slate-600 truncate">
                    {tot.productName}
                  </p>
                  <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {tot.units} un
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {tot.kg.toFixed(3)} kg
                  </p>
                </div>
              ))}
            </div>
          </Card>
        )}

        <div className="space-y-3">
          {queue.length > 0 ? (
            queue.map((q) => {
              const itemsSnapshot = buildOrderItemsWithSnapshots(
                q.company,
                q.order.items
              );
              const orderTotal = itemsSnapshot.reduce(
                (acc, it) => acc + it.quantity * it.price,
                0
              );

              return (
                <Card
                  key={q.order.id}
                  className={`p-4 transition-colors ${
                    q.isConfirmed ? 'border-emerald-200 bg-emerald-50/20' : ''
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h4 className="text-sm font-bold text-slate-900">
                          {q.company.name}
                        </h4>
                        <span
                          className={`text-xs font-medium ${
                            q.isConfirmed ? 'text-emerald-700' : 'text-amber-600'
                          }`}
                        >
                          {q.isConfirmed ? '● Confirmado' : '○ Aguardando confirmação'}
                        </span>
                        {q.company.isRouteCustomer && (
                          <span className="text-xs text-slate-500">· Rota</span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                        {q.order.items.map((it, idx) => (
                          <span key={idx}>
                            <strong className="text-slate-800">{it.productName}:</strong>{' '}
                            <span className="font-mono tabular-nums">{it.quantity} un</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right mr-2">
                        <p className="text-[11px] text-slate-400">Valor estimado</p>
                        <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                          {orderTotal.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(q)}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                        title="Editar quantidades"
                      >
                        <PencilIcon className="h-4 w-4" />
                      </button>

                      {q.isConfirmed ? (
                        <Button
                          variant="secondary"
                          className="px-3 py-1.5 text-xs"
                          onClick={() => onUnconfirmOrder(q.company.id, q.order.id)}
                        >
                          <ArrowPathIcon className="h-3.5 w-3.5" />
                          Reabrir
                        </Button>
                      ) : (
                        <Button
                          className="px-3 py-1.5 text-xs"
                          onClick={() =>
                            onConfirmOrder(
                              q.company.id,
                              itemsSnapshot,
                              selectedDate,
                              selectedPeriod,
                              q.isDraft ? undefined : q.order.id
                            )
                          }
                        >
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          Confirmar
                        </Button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onDeleteOrder(
                            q.company.id,
                            q.order.id,
                            selectedPeriod,
                            selectedDate,
                            q.isDraft
                          )
                        }
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        title="Remover da fila"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })
          ) : (
            <Card className="p-10 text-center">
              <p className="text-sm text-slate-500">
                Nenhum pedido programado para esta data e turno.
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Layout de Impressão A4 (2 colunas) */}
      <div className="hidden print:grid print:grid-cols-2 gap-4 text-black">
        {queue.map((q) => {
          const itemsSnapshot = buildOrderItemsWithSnapshots(q.company, q.order.items);
          const orderTotal = itemsSnapshot.reduce(
            (acc, it) => acc + it.quantity * it.price,
            0
          );
          return (
            <div
              key={`print-${q.order.id}`}
              className="border border-slate-400 p-3 rounded text-xs break-inside-avoid"
            >
              <div className="border-b border-slate-300 pb-1.5 mb-2 flex justify-between">
                <div>
                  <p className="font-bold uppercase">{settings.companyName}</p>
                  <p className="font-semibold text-sm">{q.company.name}</p>
                </div>
                <div className="text-right">
                  <p>{selectedDate.split('-').reverse().join('/')}</p>
                  <p>{selectedPeriod === 'morning' ? 'Manhã' : 'Tarde'}</p>
                </div>
              </div>
              <table className="w-full text-xs">
                <tbody>
                  {itemsSnapshot.map((it, idx) => (
                    <tr key={idx} className="border-b border-slate-200">
                      <td className="py-1">{it.productName}</td>
                      <td className="py-1 text-right font-mono">{it.quantity} un</td>
                      <td className="py-1 text-right font-mono">
                        {(it.quantity * it.price).toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 pt-1.5 flex justify-between font-bold">
                <span>Total</span>
                <span className="font-mono">
                  {orderTotal.toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                  })}
                </span>
              </div>
              <div className="mt-5 pt-2 border-t border-dashed border-slate-400 text-[10px] text-center">
                Assinatura do Recebedor
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Editar Quantidades */}
      {editingItem &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setEditingItem(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Ajustar Pedido — {editingItem.company.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {formattedDate} · {selectedPeriod === 'morning' ? 'Manhã' : 'Tarde'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
                {editItems.map((it, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={it.productName}
                      onChange={(e) => {
                        const copy = [...editItems];
                        copy[idx].productName = e.target.value;
                        setEditItems(copy);
                      }}
                      className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-orange-500"
                    >
                      <option value="">Selecione...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={it.quantity}
                      onChange={(e) => {
                        const copy = [...editItems];
                        copy[idx].quantity = Math.max(1, Number(e.target.value) || 1);
                        setEditItems(copy);
                      }}
                      className="w-24 px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono text-right outline-none focus:border-orange-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditItems(editItems.filter((_, i) => i !== idx))
                      }
                      className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setEditItems([
                      ...editItems,
                      { productName: products[0]?.name || '', quantity: 10 },
                    ])
                  }
                  className="text-xs font-medium text-orange-700 hover:underline cursor-pointer"
                >
                  + Adicionar produto
                </button>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
                <Button variant="secondary" onClick={() => setEditingItem(null)}>
                  Cancelar
                </Button>
                <Button onClick={handleSaveEditAndConfirm}>
                  Salvar e Confirmar
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal Pedido Avulso */}
      {isAdhocOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setIsAdhocOpen(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Lançar Pedido na Fila
                </h3>
                <button
                  type="button"
                  onClick={() => setIsAdhocOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveAdhoc} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Cliente
                  </label>
                  <select
                    value={adhocCompanyId}
                    onChange={(e) => setAdhocCompanyId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-orange-500"
                    required
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {adhocItems.map((it, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={it.productName}
                        onChange={(e) => {
                          const copy = [...adhocItems];
                          copy[idx].productName = e.target.value;
                          setAdhocItems(copy);
                        }}
                        className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-orange-500"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) => {
                          const copy = [...adhocItems];
                          copy[idx].quantity = Math.max(1, Number(e.target.value) || 1);
                          setAdhocItems(copy);
                        }}
                        className="w-24 px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono text-right outline-none focus:border-orange-500"
                      />
                      {adhocItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setAdhocItems(adhocItems.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setAdhocItems([
                        ...adhocItems,
                        { productName: products[0]?.name || '', quantity: 10 },
                      ])
                    }
                    className="text-xs font-medium text-orange-700 hover:underline cursor-pointer"
                  >
                    + Adicionar item
                  </button>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsAdhocOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">Adicionar e Confirmar</Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default ScheduledConfirmation;
