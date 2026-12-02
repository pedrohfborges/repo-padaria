import React, { useState, useMemo, useEffect } from 'react';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import MonthlyClosingReport from './MonthlyClosingReport';
import { getLocalDateString } from '../src/services/orderService';

interface ReportsProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  initialTab?: 'overview' | 'closing';
  initialCompanyId?: string;
}

const Reports: React.FC<ReportsProps> = ({
  companies,
  products,
  settings,
  initialTab = 'overview',
  initialCompanyId,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'closing'>(
    initialCompanyId ? 'closing' : initialTab
  );
  const [range, setRange] = useState<'7d' | 'month' | '30d' | 'all'>('30d');

  useEffect(() => {
    if (initialCompanyId) {
      setActiveTab('closing');
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, initialCompanyId]);

  const analytics = useMemo(() => {
    const today = getLocalDateString(0);
    const monthPrefix = today.slice(0, 7);
    const cutoff7 = getLocalDateString(-6);
    const cutoff30 = getLocalDateString(-29);

    let totalRevenue = 0;
    let totalOrders = 0;
    let totalUnits = 0;
    let doorRevenue = 0;
    let routeRevenue = 0;

    const byDate = new Map<string, number>();
    const byProduct = new Map<string, { units: number; revenue: number }>();
    const byClient = new Map<string, { orders: number; revenue: number }>();

    companies.forEach((company) => {
      company.orders.forEach((order) => {
        if (order.status !== 'confirmed') return;
        const d = order.date.split('T')[0];

        if (range === '7d' && d < cutoff7) return;
        if (range === '30d' && d < cutoff30) return;
        if (range === 'month' && !d.startsWith(monthPrefix)) return;

        const orderTotal = order.items.reduce(
          (sum, it) => sum + it.quantity * (it.price || 0),
          0
        );
        const orderUnits = order.items.reduce((sum, it) => sum + it.quantity, 0);

        totalRevenue += orderTotal;
        totalOrders += 1;
        totalUnits += orderUnits;

        if (order.isDoorSale) {
          doorRevenue += orderTotal;
        } else {
          routeRevenue += orderTotal;
        }

        byDate.set(d, (byDate.get(d) || 0) + orderTotal);

        const cEntry = byClient.get(company.name) || { orders: 0, revenue: 0 };
        cEntry.orders += 1;
        cEntry.revenue += orderTotal;
        byClient.set(company.name, cEntry);

        order.items.forEach((it) => {
          const pEntry = byProduct.get(it.productName) || { units: 0, revenue: 0 };
          pEntry.units += it.quantity;
          pEntry.revenue += it.quantity * (it.price || 0);
          byProduct.set(it.productName, pEntry);
        });
      });
    });

    const dailySeries = Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14);

    const maxDaily = Math.max(1, ...dailySeries.map(([, val]) => val));

    const topProducts = Array.from(byProduct.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    const topClients = Array.from(byClient.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    return {
      totalRevenue,
      totalOrders,
      totalUnits,
      ticketAvg: totalOrders > 0 ? totalRevenue / totalOrders : 0,
      doorRevenue,
      routeRevenue,
      dailySeries,
      maxDaily,
      topProducts,
      topClients,
    };
  }, [companies, range]);

  const formatBRL = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Relatórios e Fechamento
          </h2>
          <p className="text-sm text-slate-500">
            Acompanhe desempenho de vendas e gere o fechamento mensal em PDF por cliente.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-orange-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Visão Geral
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('closing')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'closing'
                ? 'bg-orange-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Fechamento Mensal (PDF)
          </button>
        </div>
      </div>

      {activeTab === 'closing' ? (
        <MonthlyClosingReport
          companies={companies}
          products={products}
          settings={settings}
          initialCompanyId={initialCompanyId}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: '7d', label: 'Últimos 7 dias' },
                { id: 'month', label: 'Mês Atual' },
                { id: '30d', label: 'Últimos 30 dias' },
                { id: 'all', label: 'Todo o Período' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  range === opt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Faturamento Confirmado</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatBRL(analytics.totalRevenue)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Pedidos Confirmados</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {analytics.totalOrders}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Ticket Médio</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {formatBRL(analytics.ticketAvg)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Unidades Entregues</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {analytics.totalUnits.toLocaleString('pt-BR')} un
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="p-5 lg:col-span-2">
              <h3 className="text-sm font-bold text-slate-900 mb-4">
                Faturamento Diário (últimos lançamentos)
              </h3>
              {analytics.dailySeries.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">
                  Sem pedidos confirmados no período selecionado.
                </p>
              ) : (
                <div className="h-52 flex items-end gap-2 pt-4">
                  {analytics.dailySeries.map(([date, value]) => {
                    const pct = Math.max(6, Math.round((value / analytics.maxDaily) * 100));
                    return (
                      <div
                        key={date}
                        className="flex-1 flex flex-col items-center gap-1.5 min-w-0 group"
                        title={`${date.split('-').reverse().join('/')}: ${formatBRL(value)}`}
                      >
                        <div className="w-full flex items-end justify-center h-40">
                          <div
                            style={{ height: `${pct}%` }}
                            className="w-full max-w-[32px] rounded-t-md bg-orange-500 group-hover:bg-orange-600 transition-colors"
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 truncate">
                          {date.slice(8, 10)}/{date.slice(5, 7)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Canais de Venda
              </h3>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">Rota & Programados</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatBRL(analytics.routeRevenue)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-orange-500"
                      style={{
                        width: `${
                          analytics.totalRevenue > 0
                            ? Math.round(
                                (analytics.routeRevenue / analytics.totalRevenue) * 100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">Venda na Porta</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatBRL(analytics.doorRevenue)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-slate-700"
                      style={{
                        width: `${
                          analytics.totalRevenue > 0
                            ? Math.round(
                                (analytics.doorRevenue / analytics.totalRevenue) * 100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Produtos Mais Vendidos
              </h3>
              {analytics.topProducts.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">Sem dados no período.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {analytics.topProducts.map((p) => (
                    <div
                      key={p.name}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {p.units.toLocaleString('pt-BR')} un
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatBRL(p.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Principais Clientes
              </h3>
              {analytics.topClients.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">Sem dados no período.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {analytics.topClients.map((c) => (
                    <div
                      key={c.name}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">
                          {c.orders} {c.orders === 1 ? 'pedido' : 'pedidos'}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatBRL(c.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};

export default Reports;
