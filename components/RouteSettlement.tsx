import React, { useState, useEffect } from 'react';
import { Company, Product } from '../types';
import Button from './common/Button';
import Avatar from './common/Avatar';
import { CheckCircleIcon, CalendarDaysIcon, PrinterIcon, BuildingStorefrontIcon } from './Icons';
import {
  getRouteRecurringOrdersByDate,
  getLocalDateString,
  QueueItem,
} from '../src/services/orderService';

interface RouteSettlementProps {
  companies: Company[];
  products: Product[];
}

interface GroupedRouteItem {
  company: Company;
  items: { productName: string; quantity: number; price: number }[];
  originalQueueItems: QueueItem[];
}

const RouteSettlement: React.FC<RouteSettlementProps> = ({ companies }) => {
  const [allQueueItems, setAllQueueItems] = useState<QueueItem[]>([]);
  const [printingItem, setPrintingItem] = useState<GroupedRouteItem | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString(0));
  const [completedClients, setCompletedClients] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const items = getRouteRecurringOrdersByDate(companies, selectedDate);
    setAllQueueItems(items);

    const saved = localStorage.getItem(`route_completed_${selectedDate}`);
    if (saved) {
      setCompletedClients(JSON.parse(saved));
    } else {
      setCompletedClients({});
    }
  }, [companies, selectedDate]);

  const toggleClientCompletion = (companyId: string) => {
    const newCompleted = { ...completedClients, [companyId]: !completedClients[companyId] };
    setCompletedClients(newCompleted);
    localStorage.setItem(`route_completed_${selectedDate}`, JSON.stringify(newCompleted));
  };

  const groupedItems: GroupedRouteItem[] = allQueueItems.reduce(
    (acc: GroupedRouteItem[], qItem) => {
      const existing = acc.find((item) => item.company.id === qItem.company.id);

      if (existing) {
        qItem.order.items.forEach((it) => {
          const existingProd = existing.items.find((p) => p.productName === it.productName);
          if (existingProd) {
            existingProd.quantity += it.quantity;
          } else {
            existing.items.push({
              productName: it.productName,
              quantity: it.quantity,
              price: it.price || 0,
            });
          }
        });
        existing.originalQueueItems.push(qItem);
      } else {
        acc.push({
          company: qItem.company,
          items: qItem.order.items.map((it) => ({
            productName: it.productName,
            quantity: it.quantity,
            price: it.price || 0,
          })),
          originalQueueItems: [qItem],
        });
      }
      return acc;
    },
    []
  );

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
    item.order.items.forEach((it: any) => {
      acc[it.productName] = (acc[it.productName] || 0) + it.quantity;
    });
    return acc;
  }, {});

  return (
    <>
      <div className="space-y-6 animate-fade-in no-print">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
              <CalendarDaysIcon className="h-4 w-4 text-slate-400" />
              <input
                id="date-select"
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-sm font-medium text-slate-800 outline-none cursor-pointer"
              />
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
        {allQueueItems.length > 0 && (
          <div className="bg-white border border-slate-200/80 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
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
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groupedItems.map((groupedItem) => {
                    const isCompleted = completedClients[groupedItem.company.id];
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
                          isCompleted ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => toggleClientCompletion(groupedItem.company.id)}
                            className={`h-5 w-5 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                              isCompleted
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 hover:border-emerald-600 bg-white text-transparent'
                            }`}
                            title={isCompleted ? 'Reabrir entrega' : 'Marcar entrega concluída'}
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
                              className={isCompleted ? 'grayscale' : ''}
                            />
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-semibold text-slate-900 truncate ${
                                  isCompleted ? 'line-through text-slate-400' : ''
                                }`}
                              >
                                {groupedItem.company.name}
                              </p>
                              <p className="text-xs text-slate-500">{periodsText}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <p
                            className={`text-sm font-mono tabular-nums text-slate-700 ${
                              isCompleted ? 'line-through text-slate-400' : ''
                            }`}
                          >
                            {groupedItem.items
                              .map((it) => `${it.quantity}x ${it.productName}`)
                              .join(' · ')}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handlePrintIndividual(groupedItem)}
                            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Imprimir cupom de rota"
                          >
                            <PrinterIcon className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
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
