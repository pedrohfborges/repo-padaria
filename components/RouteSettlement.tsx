import React, { useState, useEffect, useMemo } from 'react';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  getLocalDateString,
  getRouteRecurringOrdersByDate,
  QueueItem,
} from '../src/services/orderService';
import { getEffectiveOrderUnitPrice } from '../src/lib/pricing';
import { api } from '../src/services/api';
import { CheckCircleIcon, PrinterIcon, SunIcon, MoonIcon } from './Icons';

interface RouteSettlementProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
}

const RouteSettlement: React.FC<RouteSettlementProps> = ({
  companies,
  products,
  settings,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateString(0));
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [printTargetId, setPrintTargetId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setCompletedIds([]);
    api
      .getRouteCompletions(selectedDate)
      .then((r) => !cancelled && setCompletedIds(r.completedIds))
      .catch(() => !cancelled && setCompletedIds([]));
    return () => {
      cancelled = true;
    };
  }, [selectedDate]);

  const toggleCompleted = (companyId: string) => {
    // atualização otimista; o servidor devolve o estado definitivo
    setCompletedIds((prev) =>
      prev.includes(companyId) ? prev.filter((id) => id !== companyId) : [...prev, companyId]
    );
    api
      .toggleRouteCompletion(companyId, selectedDate)
      .then((r) => setCompletedIds(r.completedIds))
      .catch(() =>
        api
          .getRouteCompletions(selectedDate)
          .then((r) => setCompletedIds(r.completedIds))
          .catch(() => undefined)
      );
  };

  const groupedRoute = useMemo(() => {
    const queue = getRouteRecurringOrdersByDate(companies, selectedDate);
    const map = new Map<
      string,
      {
        company: Company;
        morning?: QueueItem;
        afternoon?: QueueItem;
      }
    >();

    queue.forEach((item) => {
      const entry = map.get(item.company.id) || { company: item.company };
      if (item.order.period === 'afternoon') {
        entry.afternoon = item;
      } else {
        entry.morning = item;
      }
      map.set(item.company.id, entry);
    });

    return Array.from(map.values()).sort((a, b) =>
      a.company.name.localeCompare(b.company.name)
    );
  }, [companies, selectedDate]);

  const calcQueueItemTotal = (q?: QueueItem) => {
    if (!q) return 0;
    return q.order.items.reduce((sum, it) => {
      const prod = products.find((p) => p.name === it.productName);
      const setting = prod
        ? q.company.productSettings?.find((s) => s.productId === prod.id)
        : undefined;
      const unitPrice =
        it.price > 0 ? it.price : getEffectiveOrderUnitPrice(setting, prod);
      return sum + it.quantity * unitPrice;
    }, 0);
  };

  const handlePrintThermal = (companyId: string | null) => {
    setPrintTargetId(companyId);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const routeItemsToPrint = printTargetId
    ? groupedRoute.filter((g) => g.company.id === printTargetId)
    : groupedRoute;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="print:hidden space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Acerto de Rota</h2>
            <p className="text-sm text-slate-500">
              Entregas agrupadas por cliente de rota (manhã + tarde) e impressão térmica 80mm.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:border-orange-500"
            />
            {groupedRoute.length > 0 && (
              <Button variant="secondary" onClick={() => handlePrintThermal(null)}>
                <PrinterIcon className="h-4 w-4" />
                Imprimir Rota (80mm)
              </Button>
            )}
          </div>
        </div>

        {groupedRoute.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupedRoute.map(({ company, morning, afternoon }) => {
              const isDone = completedIds.includes(company.id);
              const totalValue =
                calcQueueItemTotal(morning) + calcQueueItemTotal(afternoon);

              return (
                <Card
                  key={company.id}
                  className={`p-5 transition-colors ${
                    isDone ? 'border-emerald-200 bg-emerald-50/20' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {company.name}
                      </h3>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {company.address}
                        {company.number ? `, ${company.number}` : ''} ·{' '}
                        {company.bairro || 'Centro'}
                      </p>
                    </div>

                    <span className="text-sm font-bold text-slate-900 font-mono tabular-nums shrink-0">
                      {totalValue.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      })}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2.5 text-xs">
                    {morning && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="flex items-center justify-between mb-1">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <SunIcon className="h-3.5 w-3.5 text-amber-500" />
                            Manhã
                          </span>
                          <span
                            className={
                              morning.isConfirmed
                                ? 'text-emerald-700 font-medium'
                                : 'text-amber-600 font-medium'
                            }
                          >
                            {morning.isConfirmed ? 'Confirmado' : 'Programado'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                          {morning.order.items.map((it, idx) => (
                            <span key={idx}>
                              {it.productName}:{' '}
                              <strong className="font-mono">{it.quantity} un</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {afternoon && (
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                        <div className="flex items-center justify-between mb-1">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <MoonIcon className="h-3.5 w-3.5 text-indigo-500" />
                            Tarde
                          </span>
                          <span
                            className={
                              afternoon.isConfirmed
                                ? 'text-emerald-700 font-medium'
                                : 'text-amber-600 font-medium'
                            }
                          >
                            {afternoon.isConfirmed ? 'Confirmado' : 'Programado'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                          {afternoon.order.items.map((it, idx) => (
                            <span key={idx}>
                              {it.productName}:{' '}
                              <strong className="font-mono">{it.quantity} un</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <Button
                      variant="secondary"
                      className="px-3 py-1.5 text-xs"
                      onClick={() => handlePrintThermal(company.id)}
                    >
                      <PrinterIcon className="h-3.5 w-3.5" />
                      Recibo 80mm
                    </Button>
                    <Button
                      variant={isDone ? 'secondary' : 'primary'}
                      className="px-3 py-1.5 text-xs"
                      onClick={() => toggleCompleted(company.id)}
                    >
                      <CheckCircleIcon className="h-3.5 w-3.5" />
                      {isDone ? 'Entrega Concluída' : 'Marcar Entregue'}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="p-10 text-center">
            <p className="text-sm text-slate-500">
              Nenhuma entrega de rota programada para esta data.
            </p>
          </Card>
        )}
      </div>

      {/* Cupom Térmico 80mm */}
      <div className="hidden print:block text-black font-mono text-[11px] max-w-[78mm] mx-auto space-y-6">
        {routeItemsToPrint.map(({ company, morning, afternoon }) => {
          const totalValue =
            calcQueueItemTotal(morning) + calcQueueItemTotal(afternoon);
          return (
            <div
              key={`thermal-${company.id}`}
              className="border-b-2 border-dashed border-black pb-4 break-after-page"
            >
              <p className="text-center font-bold uppercase text-xs">
                {settings.companyName}
              </p>
              <p className="text-center text-[10px]">ACERTO DE ROTA</p>
              <p className="mt-2 font-bold">{company.name}</p>
              <p>Data: {selectedDate.split('-').reverse().join('/')}</p>
              <hr className="border-dashed border-black my-2" />

              {morning && (
                <div className="mb-2">
                  <p className="font-bold">[MANHÃ]</p>
                  {morning.order.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{it.productName}</span>
                      <span>{it.quantity} un</span>
                    </div>
                  ))}
                </div>
              )}

              {afternoon && (
                <div className="mb-2">
                  <p className="font-bold">[TARDE]</p>
                  {afternoon.order.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{it.productName}</span>
                      <span>{it.quantity} un</span>
                    </div>
                  ))}
                </div>
              )}

              <hr className="border-dashed border-black my-2" />
              <div className="flex justify-between font-bold text-xs">
                <span>TOTAL</span>
                <span>
                  {totalValue.toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                  })}
                </span>
              </div>
              <div className="mt-6 pt-2 border-t border-black text-center text-[10px]">
                Assinatura do Cliente
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RouteSettlement;
