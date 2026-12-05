import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Company, Product } from '../types';
import Button from './common/Button';
import Avatar from './common/Avatar';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  CheckCircleIcon,
  CalendarDaysIcon,
  PrinterIcon,
  BuildingStorefrontIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CurrencyDollarIcon,
  XMarkIcon,
} from './Icons';
import {
  getRouteRecurringOrdersByDate,
  getLocalDateString,
  QueueItem,
} from '../src/services/orderService';
import {
  RouteSettlementRecord,
  calculateRouteDayTotal,
  formatBRL,
  getRouteItemUnitPrice,
  getRoutePreviousBalance,
  getRouteRecordForDate,
  loadRouteSettlementLedger,
  removeRouteSettlementRecord,
  roundCurrency,
  shiftDateString,
  upsertRouteSettlementRecord,
} from '../src/services/routeSettlementService';
import {
  formatAmountToBRLMask,
  maskCurrencyBRL,
  parseCurrencyBRL,
} from '../src/lib/masks';

interface RouteSettlementProps {
  companies: Company[];
  products: Product[];
}

interface GroupedRouteItem {
  company: Company;
  items: { productName: string; quantity: number; price: number; subtotal: number }[];
  originalQueueItems: QueueItem[];
  dayTotal: number;
}

interface ActiveSettlementTarget {
  company: Company;
  items: { productName: string; quantity: number; price: number; subtotal: number }[];
  dayTotal: number;
  previousBalance: number;
  existingRecord?: RouteSettlementRecord;
  isLegacyCompleted: boolean;
}

const RouteSettlementModal: React.FC<{
  target: ActiveSettlementTarget;
  displayDate: string;
  onSave: (amountPaid: number, note: string) => void;
  onUndo: () => void;
  onClose: () => void;
}> = ({ target, displayDate, onSave, onUndo, onClose }) => {
  const totalToCharge = roundCurrency(target.dayTotal + target.previousBalance);

  const [paymentMode, setPaymentMode] = useState<'full' | 'partial'>(() => {
    if (target.existingRecord && target.existingRecord.amountPaid < totalToCharge - 0.005) {
      return 'partial';
    }
    return 'full';
  });

  const [partialPaidInput, setPartialPaidInput] = useState<string>(() => {
    if (target.existingRecord && target.existingRecord.amountPaid < totalToCharge - 0.005) {
      return formatAmountToBRLMask(target.existingRecord.amountPaid);
    }
    return 'R$ 0,00';
  });

  const [note, setNote] = useState<string>(() => target.existingRecord?.note || '');
  const [modalError, setModalError] = useState<string | null>(null);

  const parsedPartial = parseCurrencyBRL(partialPaidInput);
  const resolvedPaidAmount =
    paymentMode === 'full' ? totalToCharge : Math.max(0, roundCurrency(parsedPartial));

  const remainingAfter = Math.max(0, roundCurrency(totalToCharge - resolvedPaidAmount));
  const isAlreadySettled = Boolean(target.existingRecord) || target.isLegacyCompleted;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMode === 'partial') {
      if (parsedPartial > totalToCharge + 0.005) {
        setModalError(
          `O valor pago não pode ser maior que o total a cobrar (${formatBRL(totalToCharge)}).`
        );
        return;
      }
    }
    onSave(resolvedPaidAmount, note.trim());
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <SaveSuccessPopup
        variant="error"
        title="Verifique o valor"
        message={modalError}
        onClose={() => setModalError(null)}
      />

      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center shrink-0">
          <div className="min-w-0 pr-3">
            <h3 className="text-base font-display font-semibold text-slate-900 truncate">
              Acerto de Rota — {target.company.name}
            </h3>
            <p className="text-xs text-slate-500">{displayDate}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {/* Items Summary */}
            {target.items.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-500">Produtos entregues na data</p>
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl divide-y divide-slate-200/60 max-h-36 overflow-y-auto">
                  {target.items.map((it, idx) => (
                    <div
                      key={`${it.productName}-${idx}`}
                      className="px-3.5 py-2 flex items-center justify-between text-xs gap-2"
                    >
                      <span className="text-slate-700 font-medium truncate">
                        <span className="font-mono font-semibold text-slate-900">
                          {it.quantity}x
                        </span>{' '}
                        {it.productName}
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 shrink-0">
                        {formatBRL(it.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Totals Breakdown */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between items-center text-xs text-slate-600">
                <span>Entrega do dia</span>
                <span className="font-mono tabular-nums font-medium text-slate-800">
                  {formatBRL(target.dayTotal)}
                </span>
              </div>
              {target.previousBalance > 0.005 && (
                <div className="flex justify-between items-center text-xs text-amber-700 font-medium">
                  <span>Saldo pendente anterior</span>
                  <span className="font-mono tabular-nums">
                    + {formatBRL(target.previousBalance)}
                  </span>
                </div>
              )}
              <div className="pt-1.5 border-t border-slate-200 flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-800">Total a cobrar</span>
                <span className="text-base font-mono tabular-nums font-bold text-slate-900">
                  {formatBRL(totalToCharge)}
                </span>
              </div>
            </div>

            {totalToCharge > 0.005 ? (
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-slate-600">
                  Pagamento na Rota
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPaymentMode('full')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-all cursor-pointer ${
                      paymentMode === 'full'
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pago Total
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('partial')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-all cursor-pointer ${
                      paymentMode === 'partial'
                        ? 'bg-white text-orange-600 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pago Parcial
                  </button>
                </div>

                {paymentMode === 'partial' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Quanto o cliente pagou hoje?
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={partialPaidInput}
                      onChange={(e) => setPartialPaidInput(maskCurrencyBRL(e.target.value))}
                      placeholder="R$ 0,00"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 text-sm font-mono tabular-nums font-semibold text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                      autoFocus
                    />
                  </div>
                )}

                <div
                  className={`p-3 rounded-lg border text-xs font-medium flex justify-between items-center ${
                    remainingAfter > 0.005
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <span>
                    {remainingAfter > 0.005
                      ? 'Fica devendo para o dia seguinte'
                      : 'Situação após o acerto'}
                  </span>
                  <span className="font-mono tabular-nums font-bold">
                    {remainingAfter > 0.005 ? formatBRL(remainingAfter) : 'Quitado'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600">
                Os produtos deste cliente ainda estão sem valor unitário cadastrado. Você pode marcar a entrega como concluída normalmente.
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex.: Pagou no PIX, acerta o restante amanhã"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-2.5 shrink-0">
            <div>
              {isAlreadySettled && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                >
                  Reabrir acerto
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit">Confirmar Acerto</Button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

const RouteSettlement: React.FC<RouteSettlementProps> = ({ companies, products }) => {
  const [allQueueItems, setAllQueueItems] = useState<QueueItem[]>([]);
  const [printingItem, setPrintingItem] = useState<GroupedRouteItem | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString(0));
  const [completedClients, setCompletedClients] = useState<Record<string, boolean>>({});
  const [ledgerRecords, setLedgerRecords] = useState<RouteSettlementRecord[]>(() =>
    loadRouteSettlementLedger()
  );
  const [activeTarget, setActiveTarget] = useState<ActiveSettlementTarget | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const items = getRouteRecurringOrdersByDate(companies, selectedDate);
    setAllQueueItems(items);

    try {
      const saved = localStorage.getItem(`route_completed_${selectedDate}`);
      setCompletedClients(saved ? JSON.parse(saved) : {});
    } catch {
      setCompletedClients({});
    }

    setLedgerRecords(loadRouteSettlementLedger());
  }, [companies, selectedDate]);

  const groupedItems: GroupedRouteItem[] = allQueueItems.reduce(
    (acc: GroupedRouteItem[], qItem) => {
      const existing = acc.find((item) => item.company.id === qItem.company.id);

      if (existing) {
        qItem.order.items.forEach((it) => {
          const unitPrice = getRouteItemUnitPrice(
            qItem.company,
            products,
            it.productName,
            it.price
          );
          const itemSubtotal = roundCurrency(it.quantity * unitPrice);
          const existingProd = existing.items.find((p) => p.productName === it.productName);
          if (existingProd) {
            existingProd.quantity += it.quantity;
            existingProd.subtotal = roundCurrency(existingProd.subtotal + itemSubtotal);
          } else {
            existing.items.push({
              productName: it.productName,
              quantity: it.quantity,
              price: unitPrice,
              subtotal: itemSubtotal,
            });
          }
        });
        existing.originalQueueItems.push(qItem);
        existing.dayTotal = calculateRouteDayTotal(
          existing.company,
          products,
          existing.originalQueueItems
        );
      } else {
        const mappedItems = qItem.order.items.map((it) => {
          const unitPrice = getRouteItemUnitPrice(
            qItem.company,
            products,
            it.productName,
            it.price
          );
          return {
            productName: it.productName,
            quantity: it.quantity,
            price: unitPrice,
            subtotal: roundCurrency(it.quantity * unitPrice),
          };
        });
        const queueItems = [qItem];
        acc.push({
          company: qItem.company,
          items: mappedItems,
          originalQueueItems: queueItems,
          dayTotal: calculateRouteDayTotal(qItem.company, products, queueItems),
        });
      }
      return acc;
    },
    []
  );

  // Clientes de rota que NÃO têm entrega agendada nesta data, mas têm saldo pendente de dias anteriores (ou pagamento avulso registrado nesta data)
  const scheduledCompanyIds = new Set(groupedItems.map((g) => g.company.id));
  const debtOnlyClients = companies
    .filter((c) => c.isRouteCustomer && !scheduledCompanyIds.has(c.id))
    .map((company) => {
      const previousBalance = getRoutePreviousBalance(ledgerRecords, company.id, selectedDate);
      const record = getRouteRecordForDate(ledgerRecords, company.id, selectedDate);
      return { company, previousBalance, record };
    })
    .filter((entry) => entry.previousBalance > 0.005 || Boolean(entry.record));

  const syncLegacyCompleted = (companyId: string, value: boolean) => {
    const next = { ...completedClients, [companyId]: value };
    setCompletedClients(next);
    try {
      localStorage.setItem(`route_completed_${selectedDate}`, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const openSettlementModalForRow = (groupedItem: GroupedRouteItem) => {
    const previousBalance = getRoutePreviousBalance(
      ledgerRecords,
      groupedItem.company.id,
      selectedDate
    );
    const existingRecord = getRouteRecordForDate(
      ledgerRecords,
      groupedItem.company.id,
      selectedDate
    );
    setActiveTarget({
      company: groupedItem.company,
      items: groupedItem.items,
      dayTotal: groupedItem.dayTotal,
      previousBalance,
      existingRecord,
      isLegacyCompleted: Boolean(completedClients[groupedItem.company.id]),
    });
  };

  const openSettlementModalForDebtOnly = (
    company: Company,
    previousBalance: number,
    existingRecord?: RouteSettlementRecord
  ) => {
    setActiveTarget({
      company,
      items: [],
      dayTotal: 0,
      previousBalance,
      existingRecord,
      isLegacyCompleted: false,
    });
  };

  const handleSaveSettlement = (amountPaid: number, note: string) => {
    if (!activeTarget) return;
    const nextLedger = upsertRouteSettlementRecord(ledgerRecords, {
      companyId: activeTarget.company.id,
      date: selectedDate,
      dayTotal: activeTarget.dayTotal,
      amountPaid,
      note: note || undefined,
    });
    setLedgerRecords(nextLedger);
    syncLegacyCompleted(activeTarget.company.id, true);

    const totalToCharge = roundCurrency(activeTarget.dayTotal + activeTarget.previousBalance);
    const remainingAfter = Math.max(0, roundCurrency(totalToCharge - amountPaid));
    const clientName = activeTarget.company.name;

    setActiveTarget(null);

    if (remainingAfter > 0.005) {
      setSuccessMessage(
        `Acerto de ${clientName} salvo! Pago ${formatBRL(amountPaid)} · Fica ${formatBRL(remainingAfter)} somado na cobrança do próximo dia.`
      );
    } else {
      setSuccessMessage(`Acerto de ${clientName} salvo e quitado!`);
    }
  };

  const handleUndoSettlement = () => {
    if (!activeTarget) return;
    const nextLedger = removeRouteSettlementRecord(
      ledgerRecords,
      activeTarget.company.id,
      selectedDate
    );
    setLedgerRecords(nextLedger);
    syncLegacyCompleted(activeTarget.company.id, false);
    setActiveTarget(null);
  };

  const handlePrint = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPrintingItem(null);
    window.focus();
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const handlePrintIndividual = (item: GroupedRouteItem) => {
    setPrintingItem(item);
    window.focus();
    setTimeout(() => {
      window.print();
      setTimeout(() => setPrintingItem(null), 500);
    }, 100);
  };

  const handlePrintBatch = async () => {
    for (const item of groupedItems) {
      setPrintingItem(item);
      await new Promise((resolve) => setTimeout(resolve, 800));
      window.focus();
      window.print();
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    setPrintingItem(null);
  };

  const displayDate = new Date(selectedDate + 'T12:00:00Z').toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const productionSummary = allQueueItems.reduce((acc: Record<string, number>, item) => {
    item.order.items.forEach((it) => {
      acc[it.productName] = (acc[it.productName] || 0) + it.quantity;
    });
    return acc;
  }, {});

  // Financial summary for selectedDate across scheduled + debt-only route clients
  const financialTotals = (() => {
    let dayDeliveryTotal = 0;
    let previousDebtTotal = 0;
    let receivedTodayTotal = 0;

    groupedItems.forEach((g) => {
      const prev = getRoutePreviousBalance(ledgerRecords, g.company.id, selectedDate);
      const rec = getRouteRecordForDate(ledgerRecords, g.company.id, selectedDate);
      const isLegacyDone = !rec && Boolean(completedClients[g.company.id]);
      const charge = roundCurrency(g.dayTotal + prev);
      const paid = rec ? rec.amountPaid : isLegacyDone ? charge : 0;

      dayDeliveryTotal = roundCurrency(dayDeliveryTotal + g.dayTotal);
      previousDebtTotal = roundCurrency(previousDebtTotal + prev);
      receivedTodayTotal = roundCurrency(receivedTodayTotal + paid);
    });

    debtOnlyClients.forEach((d) => {
      previousDebtTotal = roundCurrency(previousDebtTotal + d.previousBalance);
      if (d.record) {
        receivedTodayTotal = roundCurrency(receivedTodayTotal + d.record.amountPaid);
      }
    });

    const totalToCharge = roundCurrency(dayDeliveryTotal + previousDebtTotal);
    const totalPending = Math.max(0, roundCurrency(totalToCharge - receivedTodayTotal));

    return {
      dayDeliveryTotal,
      previousDebtTotal,
      totalToCharge,
      receivedTodayTotal,
      totalPending,
    };
  })();

  return (
    <>
      <div className="space-y-6 animate-fade-in no-print">
        <SaveSuccessPopup
          message={successMessage}
          onClose={() => setSuccessMessage(null)}
        />

        {activeTarget && (
          <RouteSettlementModal
            target={activeTarget}
            displayDate={displayDate}
            onSave={handleSaveSettlement}
            onUndo={handleUndoSettlement}
            onClose={() => setActiveTarget(null)}
          />
        )}

        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => shiftDateString(prev, -1))}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                title="Dia anterior"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 px-2.5 py-1.5 border-x border-slate-100">
                <CalendarDaysIcon className="h-4 w-4 text-slate-400" />
                <input
                  id="date-select"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent text-sm font-medium text-slate-800 outline-none cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => shiftDateString(prev, 1))}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                title="Próximo dia"
              >
                <ChevronRightIcon className="h-4 w-4" />
              </button>
            </div>

            <span className="text-xs text-slate-500">
              <span>{displayDate}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                {groupedItems.length} cliente(s) na rota
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={handlePrint}
              disabled={allQueueItems.length === 0}
              title="Imprimir todos os cupons juntos"
            >
              <PrinterIcon className="h-4 w-4" />
              Imprimir Tudo
            </Button>

            <Button
              onClick={handlePrintBatch}
              disabled={allQueueItems.length === 0}
              title="Imprimir uma via por vez (corte automático)"
            >
              <PrinterIcon className="h-4 w-4" />
              Imprimir em Lote
            </Button>
          </div>
        </div>

        {/* Summary */}
        {(allQueueItems.length > 0 || financialTotals.totalToCharge > 0) && (
          <div className="bg-white border border-slate-200/80 rounded-xl px-5 py-3.5 space-y-3">
            {allQueueItems.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
                  Consolidado da rota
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

            {financialTotals.totalToCharge > 0 && (
              <div
                className={`flex flex-wrap items-center gap-x-6 gap-y-2 ${
                  allQueueItems.length > 0 ? 'pt-3 border-t border-slate-100' : ''
                }`}
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs text-slate-500">Entregas do dia:</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-800">
                    {formatBRL(financialTotals.dayDeliveryTotal)}
                  </span>
                </div>

                {financialTotals.previousDebtTotal > 0.005 && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs text-amber-700 font-medium">Saldo anterior:</span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-amber-800">
                      + {formatBRL(financialTotals.previousDebtTotal)}
                    </span>
                  </div>
                )}

                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs text-slate-500">Total a cobrar:</span>
                  <span className="text-xs font-mono tabular-nums font-bold text-slate-900">
                    {formatBRL(financialTotals.totalToCharge)}
                  </span>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs text-emerald-700">Recebido:</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700">
                    {formatBRL(financialTotals.receivedTodayTotal)}
                  </span>
                </div>

                {financialTotals.totalPending > 0.005 && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs text-amber-700 font-medium">Em aberto:</span>
                    <span className="text-xs font-mono tabular-nums font-bold text-amber-800">
                      {formatBRL(financialTotals.totalPending)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Route Clients Table */}
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          {groupedItems.length === 0 ? (
            <div className="p-16 text-center">
              <BuildingStorefrontIcon className="h-9 w-9 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-slate-900">
                Nenhum cliente de rota para esta data
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Aparecem aqui apenas pedidos presentes em Produção &amp; Recorrência de clientes marcados como &quot;Cliente de Rota&quot;.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70">
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 w-12">Status</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">Cliente de Rota</th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500">
                      Produtos (Manhã + Tarde)
                    </th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">
                      Cobrança / Acerto
                    </th>
                    <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groupedItems.map((groupedItem) => {
                    const record = getRouteRecordForDate(
                      ledgerRecords,
                      groupedItem.company.id,
                      selectedDate
                    );
                    const isLegacyDone = !record && Boolean(completedClients[groupedItem.company.id]);
                    const isSettled = Boolean(record) || isLegacyDone;

                    const previousBalance = getRoutePreviousBalance(
                      ledgerRecords,
                      groupedItem.company.id,
                      selectedDate
                    );
                    const totalToCharge = roundCurrency(groupedItem.dayTotal + previousBalance);
                    const amountPaid = record
                      ? record.amountPaid
                      : isLegacyDone
                        ? totalToCharge
                        : 0;
                    const remainingAfter = Math.max(0, roundCurrency(totalToCharge - amountPaid));
                    const isFullyPaid = isSettled && remainingAfter <= 0.005;
                    const hasPendingAfterSettlement = isSettled && remainingAfter > 0.005;

                    const hasMorning = groupedItem.originalQueueItems.some(
                      (i) => i.order.period === 'morning'
                    );
                    const hasAfternoon = groupedItem.originalQueueItems.some(
                      (i) => i.order.period === 'afternoon'
                    );
                    const periodsText = [
                      hasMorning ? 'Manhã' : '',
                      hasAfternoon ? 'Tarde' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <tr
                        key={groupedItem.company.id}
                        className={`hover:bg-slate-50/70 transition-colors ${
                          isFullyPaid ? 'opacity-70' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => openSettlementModalForRow(groupedItem)}
                            className={`h-5 w-5 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                              isFullyPaid
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : hasPendingAfterSettlement
                                  ? 'bg-amber-500 border-amber-500 text-white'
                                  : 'border-slate-300 hover:border-orange-500 bg-white text-transparent'
                            }`}
                            title={
                              isSettled ? 'Editar acerto do cliente' : 'Fazer acerto da entrega'
                            }
                          >
                            <CheckCircleIcon className="h-3.5 w-3.5" />
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={groupedItem.company.logoUrl}
                              name={groupedItem.company.name}
                              size="sm"
                              className={isFullyPaid ? 'grayscale' : ''}
                            />
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-semibold text-slate-900 truncate ${
                                  isFullyPaid ? 'line-through text-slate-400' : ''
                                }`}
                              >
                                {groupedItem.company.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span>{periodsText}</span>
                                {previousBalance > 0.005 && (
                                  <span className="text-amber-700 font-medium">
                                    · Saldo ant. {formatBRL(previousBalance)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p
                            className={`text-sm font-mono tabular-nums text-slate-700 ${
                              isFullyPaid ? 'line-through text-slate-400' : ''
                            }`}
                          >
                            {groupedItem.items
                              .map((it) => `${it.quantity}x ${it.productName}`)
                              .join(' · ')}
                          </p>
                          {record?.note && (
                            <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-md">
                              Obs: {record.note}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {totalToCharge > 0.005 ? (
                            <div className="space-y-0.5">
                              <p className="text-sm font-mono tabular-nums font-bold text-slate-900">
                                {formatBRL(totalToCharge)}
                              </p>
                              {previousBalance > 0.005 && (
                                <p className="text-[11px] font-mono tabular-nums text-amber-700">
                                  ({formatBRL(groupedItem.dayTotal)} hoje + {formatBRL(previousBalance)} ant.)
                                </p>
                              )}
                              {isSettled ? (
                                isFullyPaid ? (
                                  <p className="text-[11px] font-semibold text-emerald-700">
                                    Quitado ({formatBRL(amountPaid)})
                                  </p>
                                ) : amountPaid > 0.005 ? (
                                  <p className="text-[11px] font-semibold text-amber-700 font-mono tabular-nums">
                                    Pago {formatBRL(amountPaid)} · Deve {formatBRL(remainingAfter)}
                                  </p>
                                ) : (
                                  <p className="text-[11px] font-semibold text-red-600 font-mono tabular-nums">
                                    Pago R$ 0,00 · Deve {formatBRL(remainingAfter)}
                                  </p>
                                )
                              ) : (
                                <p className="text-[11px] text-slate-400">Aguardando acerto</p>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {isSettled ? 'Concluído' : 'Sem preço'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              variant={isSettled ? 'secondary' : 'primary'}
                              onClick={() => openSettlementModalForRow(groupedItem)}
                              className="px-3 py-1.5 text-xs"
                            >
                              {isSettled ? 'Editar Acerto' : 'Acertar'}
                            </Button>
                            <button
                              type="button"
                              onClick={() => handlePrintIndividual(groupedItem)}
                              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Imprimir cupom de rota"
                            >
                              <PrinterIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Route Customers with Outstanding Debt from Previous Days (without scheduled delivery on selectedDate) */}
        {debtOnlyClients.length > 0 && (
          <div className="bg-amber-50/60 border border-amber-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-amber-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CurrencyDollarIcon className="h-5 w-5 text-amber-700 shrink-0" />
                <div>
                  <h3 className="text-xs font-semibold text-amber-900">
                    Clientes de Rota com Saldo Anterior em Aberto (sem entrega nesta data)
                  </h3>
                  <p className="text-[11px] text-amber-700">
                    Valores pendentes de dias anteriores aguardando recebimento ou próxima entrega.
                  </p>
                </div>
              </div>
            </div>

            <div className="divide-y divide-amber-200/60 bg-white">
              {debtOnlyClients.map(({ company, previousBalance, record }) => {
                const paidToday = record?.amountPaid || 0;
                const remaining = Math.max(0, roundCurrency(previousBalance - paidToday));
                const isSettledToday = Boolean(record);

                return (
                  <div
                    key={company.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={company.logoUrl} name={company.name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {company.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Saldo anterior:{' '}
                          <span className="font-mono tabular-nums font-semibold text-amber-800">
                            {formatBRL(previousBalance)}
                          </span>
                          {isSettledToday && (
                            <span
                              className={`ml-2 font-semibold ${
                                remaining <= 0.005 ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              · Pago hoje {formatBRL(paidToday)}
                              {remaining > 0.005
                                ? ` · Resta ${formatBRL(remaining)}`
                                : ' · Quitado'}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <Button
                      variant={isSettledToday ? 'secondary' : 'primary'}
                      onClick={() =>
                        openSettlementModalForDebtOnly(company, previousBalance, record)
                      }
                      className="px-3 py-1.5 text-xs self-start sm:self-center shrink-0"
                    >
                      <CurrencyDollarIcon className="h-4 w-4" />
                      {isSettledToday ? 'Editar Recebimento' : 'Receber Saldo'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Print Layout (80mm Thermal Receipt) */}
      <div className="hidden print:block print:relative print:z-[9999] bg-white w-full">
        <style
          dangerouslySetInnerHTML={{
            __html: `
            @media print {
              @page { margin: 0; size: 80mm auto; }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                background: white !important;
                overflow: visible !important;
                height: auto !important;
              }
              #root, main, .flex-1, .overflow-y-auto {
                overflow: visible !important;
                height: auto !important;
                display: block !important;
              }
              .no-print { display: none !important; }
              .print-receipt {
                width: 80mm;
                padding: 5mm 3mm;
                font-family: 'Courier New', Courier, monospace;
                page-break-after: always;
                break-after: page;
                border-bottom: 2px dashed #000;
                color: #000;
                display: block;
                position: relative;
                margin: 0 auto;
              }
              .period-header {
                font-size: 14pt;
                font-weight: bold;
                margin: 4mm 0 2mm 0;
                border-bottom: 2px solid #000;
                padding-bottom: 2px;
                text-transform: uppercase;
              }
            }
          `,
          }}
        />
        {(printingItem ? [printingItem] : groupedItems).map((item) => {
          const consolidatedSummary: Record<
            string,
            { morning: number; afternoon: number; total: number }
          > = {};
          item.originalQueueItems.forEach((q) => {
            const p = q.order.period || 'morning';
            q.order.items.forEach((it) => {
              if (!consolidatedSummary[it.productName]) {
                consolidatedSummary[it.productName] = {
                  morning: 0,
                  afternoon: 0,
                  total: 0,
                };
              }
              if (p === 'morning') consolidatedSummary[it.productName].morning += it.quantity;
              else consolidatedSummary[it.productName].afternoon += it.quantity;
              consolidatedSummary[it.productName].total += it.quantity;
            });
          });

          const previousBalance = getRoutePreviousBalance(
            ledgerRecords,
            item.company.id,
            selectedDate
          );
          const totalToCharge = roundCurrency(item.dayTotal + previousBalance);
          const record = getRouteRecordForDate(ledgerRecords, item.company.id, selectedDate);
          const remainingAfter = record
            ? Math.max(0, roundCurrency(totalToCharge - record.amountPaid))
            : totalToCharge;

          return (
            <div key={item.company.id} className="print-receipt">
              <div style={{ textAlign: 'center', marginBottom: '5mm' }}>
                <h2 style={{ fontSize: '24pt', margin: '0', fontWeight: 'bold' }}>
                  ENGENHO DO PÃO
                </h2>
                <p style={{ fontSize: '14pt', margin: '2mm 0', fontWeight: 'bold' }}>
                  ACERTO DE ROTA
                </p>
                <p style={{ fontSize: '12pt', margin: '0' }}>DATA: {displayDate}</p>
              </div>

              <div
                style={{
                  borderTop: '2px dashed #000',
                  borderBottom: '2px dashed #000',
                  padding: '3mm 0',
                  marginBottom: '4mm',
                }}
              >
                <p style={{ fontSize: '16pt', margin: '0', fontWeight: 'bold' }}>
                  {item.company.name.toUpperCase()}
                </p>
                {item.company.cnpj && (
                  <p style={{ fontSize: '11pt', margin: '1mm 0 0 0' }}>
                    CNPJ: {item.company.cnpj}
                  </p>
                )}
              </div>

              <div style={{ marginBottom: '5mm' }}>
                <div className="period-header">RESUMO DE PRODUTOS</div>
                {Object.entries(consolidatedSummary).map(([name, data], idx) => (
                  <div
                    key={idx}
                    style={{
                      marginBottom: '4mm',
                      borderBottom: '1px solid #eee',
                      paddingBottom: '2mm',
                    }}
                  >
                    <p style={{ fontSize: '14pt', fontWeight: 'bold', margin: '0 0 2mm 0' }}>
                      {name.toUpperCase()}
                    </p>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '12pt',
                        paddingLeft: '2mm',
                      }}
                    >
                      <span>Manhã: {data.morning}</span>
                      <span>Tarde: {data.afternoon}</span>
                      <span style={{ fontWeight: 'bold', fontSize: '16pt' }}>
                        Total: {data.total}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {totalToCharge > 0.005 && (
                <div
                  style={{
                    marginBottom: '5mm',
                    borderTop: '2px dashed #000',
                    paddingTop: '3mm',
                  }}
                >
                  <div className="period-header">RESUMO FINANCEIRO</div>
                  <div style={{ fontSize: '12pt', lineHeight: 1.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Entrega do dia:</span>
                      <span>{formatBRL(item.dayTotal)}</span>
                    </div>
                    {previousBalance > 0.005 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Saldo anterior:</span>
                        <span>+ {formatBRL(previousBalance)}</span>
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 'bold',
                        fontSize: '14pt',
                        marginTop: '2mm',
                        borderTop: '1px solid #000',
                        paddingTop: '2mm',
                      }}
                    >
                      <span>TOTAL A COBRAR:</span>
                      <span>{formatBRL(totalToCharge)}</span>
                    </div>
                    {record && (
                      <>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            marginTop: '2mm',
                          }}
                        >
                          <span>Valor pago:</span>
                          <span>{formatBRL(record.amountPaid)}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 'bold',
                          }}
                        >
                          <span>Saldo pendente:</span>
                          <span>
                            {remainingAfter > 0.005 ? formatBRL(remainingAfter) : 'QUITADO'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div style={{ marginTop: '10mm', textAlign: 'center' }}>
                <div style={{ borderTop: '2px solid #000', width: '100%' }}>
                  <p style={{ fontSize: '12pt', marginTop: '2mm', fontWeight: 'bold' }}>
                    ASSINATURA DO CLIENTE
                  </p>
                </div>
              </div>

              <div
                style={{
                  marginTop: '8mm',
                  textAlign: 'center',
                  fontSize: '9pt',
                  opacity: '0.7',
                }}
              >
                <p style={{ margin: '0' }}>DOCUMENTO PARA CONFERÊNCIA DE ROTA</p>
                <p style={{ margin: '1mm 0 0 0' }}>{new Date().toLocaleString('pt-BR')}</p>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};

export default RouteSettlement;
