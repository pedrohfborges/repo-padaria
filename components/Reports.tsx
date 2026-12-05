import React, { useState, useMemo, useEffect } from 'react';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Avatar from './common/Avatar';
import { ChartBarIcon, DocumentTextIcon } from './Icons';
import MonthlyClosingReport from './MonthlyClosingReport';

export type ReportsTab = 'overview' | 'monthly-closing';

interface ReportsProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  initialTab?: ReportsTab;
  initialCompanyId?: string | null;
}

type PeriodFilter = '7d' | 'month' | '30d' | 'all';
type ChartMetric = 'revenue' | 'units';

const Reports: React.FC<ReportsProps> = ({
  companies,
  products,
  settings,
  initialTab = 'overview',
  initialCompanyId = null,
}) => {
  const [activeTab, setActiveTab] = useState<ReportsTab>(initialTab);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('30d');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('revenue');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredChannel, setHoveredChannel] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, initialCompanyId]);

  const formatLocalDate = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const { startDateStr, endDateStr } = useMemo(() => {
    const now = new Date();
    if (periodFilter === 'all') {
      return { startDateStr: '', endDateStr: '' };
    }
    if (periodFilter === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { startDateStr: formatLocalDate(start), endDateStr: formatLocalDate(end) };
    }
    const daysBack = periodFilter === '7d' ? 6 : 29;
    const start = new Date(now);
    start.setDate(start.getDate() - daysBack);
    return { startDateStr: formatLocalDate(start), endDateStr: formatLocalDate(now) };
  }, [periodFilter]);

  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let totalOrders = 0;
    let totalUnits = 0;
    const productStats: Record<string, { quantity: number; revenue: number }> = {};
    const dailyStats: Record<
      string,
      { date: string; revenue: number; units: number; orders: number }
    > = {};
    const channelStats = {
      morning: { label: 'Manhã', orders: 0, units: 0, revenue: 0, color: '#ea580c' },
      afternoon: { label: 'Tarde', orders: 0, units: 0, revenue: 0, color: '#0f172a' },
      door: { label: 'Venda na Porta', orders: 0, units: 0, revenue: 0, color: '#f59e0b' },
    };

    const companyStats: {
      company: Company;
      ordersCount: number;
      revenue: number;
      units: number;
    }[] = [];

    companies.forEach((company) => {
      let compRevenue = 0;
      let compOrders = 0;
      let compUnits = 0;

      company.orders.forEach((order) => {
        if (order.status !== 'confirmed' || order.isBalancePaymentOnly) return;
        const orderDate = order.date.split('T')[0];
        if (startDateStr && orderDate < startDateStr) return;
        if (endDateStr && orderDate > endDateStr) return;

        compOrders += 1;
        totalOrders += 1;

        if (!dailyStats[orderDate]) {
          dailyStats[orderDate] = { date: orderDate, revenue: 0, units: 0, orders: 0 };
        }
        dailyStats[orderDate].orders += 1;

        const channelKey = order.isDoorSale
          ? 'door'
          : order.period === 'afternoon'
            ? 'afternoon'
            : 'morning';
        channelStats[channelKey].orders += 1;

        order.items.forEach((item) => {
          const itemRevenue = item.quantity * (item.price || 0);
          compRevenue += itemRevenue;
          compUnits += item.quantity;
          totalRevenue += itemRevenue;
          totalUnits += item.quantity;

          dailyStats[orderDate].revenue += itemRevenue;
          dailyStats[orderDate].units += item.quantity;

          channelStats[channelKey].revenue += itemRevenue;
          channelStats[channelKey].units += item.quantity;

          if (!productStats[item.productName]) {
            productStats[item.productName] = { quantity: 0, revenue: 0 };
          }
          productStats[item.productName].quantity += item.quantity;
          productStats[item.productName].revenue += itemRevenue;
        });
      });

      if (compOrders > 0) {
        companyStats.push({
          company,
          ordersCount: compOrders,
          revenue: compRevenue,
          units: compUnits,
        });
      }
    });

    const topProducts = Object.entries(productStats)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.quantity - a.quantity);

    const topCompanies = [...companyStats].sort((a, b) => b.revenue - a.revenue);
    const avgTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    const dailySeries = Object.values(dailyStats).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const channels = [
      { key: 'morning', ...channelStats.morning },
      { key: 'afternoon', ...channelStats.afternoon },
      { key: 'door', ...channelStats.door },
    ].filter((c) => c.orders > 0);

    return {
      totalRevenue,
      totalOrders,
      totalUnits,
      avgTicket,
      topProducts,
      topCompanies,
      dailySeries,
      channels,
    };
  }, [companies, startDateStr, endDateStr]);

  const effectiveMetric: ChartMetric =
    chartMetric === 'revenue' && metrics.totalRevenue === 0 && metrics.totalUnits > 0
      ? 'units'
      : chartMetric;

  const maxDailyValue = useMemo(() => {
    if (metrics.dailySeries.length === 0) return 1;
    const rawMax = Math.max(
      ...metrics.dailySeries.map((d) =>
        effectiveMetric === 'revenue' ? d.revenue : d.units
      )
    );
    return rawMax > 0 ? rawMax : 1;
  }, [metrics.dailySeries, effectiveMetric]);

  const maxProductQty = useMemo(
    () => Math.max(1, ...metrics.topProducts.map((p) => p.quantity)),
    [metrics.topProducts]
  );

  const maxCompanyRevenue = useMemo(
    () => Math.max(1, ...metrics.topCompanies.map((c) => c.revenue)),
    [metrics.topCompanies]
  );

  const formatShortDate = (dateStr: string) => {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}`;
  };

  // SVG Bar Chart geometry
  const chartW = 640;
  const chartH = 220;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const dailyCount = metrics.dailySeries.length;
  const slotW = dailyCount > 0 ? plotW / dailyCount : plotW;
  const barW = Math.min(40, Math.max(10, slotW * 0.56));
  const labelStep = dailyCount > 12 ? Math.ceil(dailyCount / 8) : 1;

  // Donut Chart geometry
  const donutSize = 156;
  const donutStroke = 22;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  let cumulativeOffset = 0;
  const donutSegments = metrics.channels.map((ch) => {
    const share = metrics.totalOrders > 0 ? ch.orders / metrics.totalOrders : 0;
    const gap = metrics.channels.length > 1 ? 3 : 0;
    const dashLength = Math.max(0, share * donutCircumference - gap);
    const dashOffset = -cumulativeOffset;
    cumulativeOffset += share * donutCircumference;
    return {
      ...ch,
      share,
      dashLength,
      dashOffset,
    };
  });

  const hoveredDay = hoveredDayIdx !== null ? metrics.dailySeries[hoveredDayIdx] : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Report Mode Underline Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200">
        <nav
          aria-label="Seções de relatórios"
          className="flex items-center gap-6 overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <ChartBarIcon className="h-4 w-4" />
            <span>Visão Geral e Gráficos</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monthly-closing')}
            className={`inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'monthly-closing'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <DocumentTextIcon className="h-4 w-4" />
            <span>Fechamento Mensal (PDF)</span>
          </button>
        </nav>

        {activeTab === 'overview' && (
          <div className="flex flex-wrap items-center gap-1 pb-2 self-start sm:self-auto">
            {(
              [
                { id: '7d', label: 'Últimos 7 dias' },
                { id: 'month', label: 'Este mês' },
                { id: '30d', label: 'Últimos 30 dias' },
                { id: 'all', label: 'Todo período' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  periodFilter === opt.id
                    ? 'bg-orange-50 text-orange-700 font-semibold'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'monthly-closing' ? (
        <MonthlyClosingReport
          companies={companies}
          products={products}
          settings={settings}
          initialCompanyId={initialCompanyId}
        />
      ) : (
        <>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Faturamento Confirmado</p>
          <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {metrics.totalRevenue.toLocaleString('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            })}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Pedidos Confirmados</p>
          <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {metrics.totalOrders}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Itens Produzidos</p>
          <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {metrics.totalUnits}
          </p>
        </Card>

        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Ticket Médio</p>
          <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
            {metrics.avgTicket.toLocaleString('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            })}
          </p>
        </Card>
      </div>

      {metrics.totalOrders === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-200">
          <ChartBarIcon className="h-9 w-9 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">
            Sem pedidos confirmados no período
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Confirme pedidos na fila de Produção ou lance vendas na porta para visualizar os gráficos e indicadores.
          </p>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Daily Evolution Bar Chart */}
            <Card className="lg:col-span-8 p-5 flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    Evolução Diária
                  </h3>
                  <p className="text-xs text-slate-500">
                    {effectiveMetric === 'revenue'
                      ? 'Faturamento confirmado por data'
                      : 'Volume de unidades produzidas por data'}
                  </p>
                </div>

                <div className="flex items-center gap-5 border-b border-slate-200 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setChartMetric('revenue')}
                    className={`pb-2 text-xs whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                      effectiveMetric === 'revenue'
                        ? 'border-orange-600 text-orange-600 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Receita (R$)
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric('units')}
                    className={`pb-2 text-xs whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                      effectiveMetric === 'units'
                        ? 'border-orange-600 text-orange-600 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Unidades
                  </button>
                </div>
              </div>

              <div className="relative flex-1 min-h-[210px]">
                {hoveredDay && (
                  <div className="mb-2 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs inline-flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span className="font-semibold text-orange-300">
                      {formatShortDate(hoveredDay.date)}
                    </span>
                    <span>
                      {hoveredDay.revenue.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      })}
                    </span>
                    <span className="text-slate-300">
                      {hoveredDay.units} un. · {hoveredDay.orders} pedido(s)
                    </span>
                  </div>
                )}

                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-auto overflow-visible select-none"
                  role="img"
                  aria-label="Gráfico de evolução diária de pedidos"
                >
                  {/* Horizontal Gridlines & Y Labels */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + plotH * (1 - ratio);
                    const val = maxDailyValue * ratio;
                    const label =
                      effectiveMetric === 'revenue'
                        ? val >= 1000
                          ? `R$${(val / 1000).toFixed(1)}k`
                          : `R$${Math.round(val)}`
                        : `${Math.round(val)}`;
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          x2={chartW - padR}
                          y1={y}
                          y2={y}
                          stroke={ratio === 0 ? '#cbd5e1' : '#e2e8f0'}
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                          strokeWidth={1}
                        />
                        <text
                          x={padL - 8}
                          y={y + 3.5}
                          textAnchor="end"
                          className="fill-slate-400 text-[10px] font-mono"
                        >
                          {label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Bars */}
                  {metrics.dailySeries.map((day, idx) => {
                    const val = effectiveMetric === 'revenue' ? day.revenue : day.units;
                    const barHeight = Math.max(2, (val / maxDailyValue) * plotH);
                    const xCenter = padL + slotW * idx + slotW / 2;
                    const x = xCenter - barW / 2;
                    const y = padT + plotH - barHeight;
                    const isHovered = hoveredDayIdx === idx;

                    return (
                      <g
                        key={day.date}
                        onMouseEnter={() => setHoveredDayIdx(idx)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={padL + slotW * idx}
                          y={padT}
                          width={slotW}
                          height={plotH}
                          fill="transparent"
                        />
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barHeight}
                          rx={4}
                          className="transition-colors duration-150"
                          fill={isHovered ? '#c2410c' : '#ea580c'}
                          opacity={hoveredDayIdx !== null && !isHovered ? 0.45 : 1}
                        />
                        {(idx % labelStep === 0 || idx === dailyCount - 1) && (
                          <text
                            x={xCenter}
                            y={chartH - 10}
                            textAnchor="middle"
                            className="fill-slate-500 text-[10px] font-mono"
                          >
                            {formatShortDate(day.date)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </Card>

            {/* Channel / Shift Breakdown Donut */}
            <Card className="lg:col-span-4 p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-display font-semibold text-slate-900">
                  Pedidos por Turno e Canal
                </h3>
                <p className="text-xs text-slate-500">
                  Distribuição dos pedidos confirmados
                </p>
              </div>

              <div className="my-5 flex items-center justify-center">
                <div className="relative flex items-center justify-center">
                  <svg
                    width={donutSize}
                    height={donutSize}
                    viewBox={`0 0 ${donutSize} ${donutSize}`}
                    className="-rotate-90"
                    role="img"
                    aria-label="Distribuição por turno e canal"
                  >
                    <circle
                      cx={donutSize / 2}
                      cy={donutSize / 2}
                      r={donutRadius}
                      fill="none"
                      stroke="#f1f5f9"
                      strokeWidth={donutStroke}
                    />
                    {donutSegments.map((seg) => {
                      const isHovered = hoveredChannel === seg.key;
                      return (
                        <circle
                          key={seg.key}
                          cx={donutSize / 2}
                          cy={donutSize / 2}
                          r={donutRadius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={isHovered ? donutStroke + 3 : donutStroke}
                          strokeDasharray={`${seg.dashLength} ${donutCircumference}`}
                          strokeDashoffset={seg.dashOffset}
                          strokeLinecap="butt"
                          opacity={hoveredChannel && !isHovered ? 0.4 : 1}
                          className="transition-all duration-150 cursor-pointer"
                          onMouseEnter={() => setHoveredChannel(seg.key)}
                          onMouseLeave={() => setHoveredChannel(null)}
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-xl font-display font-bold text-slate-900 font-mono tabular-nums">
                      {hoveredChannel
                        ? metrics.channels.find((c) => c.key === hoveredChannel)?.orders
                        : metrics.totalOrders}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {hoveredChannel
                        ? metrics.channels.find((c) => c.key === hoveredChannel)?.label
                        : 'Pedidos'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                {donutSegments.map((seg) => (
                  <div
                    key={seg.key}
                    onMouseEnter={() => setHoveredChannel(seg.key)}
                    onMouseLeave={() => setHoveredChannel(null)}
                    className="flex items-center justify-between text-xs py-1 px-1.5 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-medium text-slate-700 truncate">
                        {seg.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                      <span className="text-slate-500">{seg.units} un.</span>
                      <span className="font-semibold text-slate-900">
                        {Math.round(seg.share * 100)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Product & Client Breakdown with Visual Bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Products */}
            <Card className="overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="text-sm font-display font-semibold text-slate-900">
                  Desempenho por Produto
                </h3>
                <p className="text-xs text-slate-500">Volume produzido e receita acumulada</p>
              </div>
              <div className="divide-y divide-slate-100">
                {metrics.topProducts.map((item) => {
                  const pct = Math.round((item.quantity / maxProductQty) * 100);
                  return (
                    <div
                      key={item.name}
                      className="px-5 py-3.5 hover:bg-slate-50/60 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {item.name}
                        </span>
                        <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums text-xs">
                          <span className="text-slate-600">{item.quantity} un.</span>
                          <span className="text-sm font-semibold text-slate-900">
                            {item.revenue.toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-orange-600 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Top Clients */}
            <Card className="overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h3 className="text-sm font-display font-semibold text-slate-900">
                  Faturamento por Cliente
                </h3>
                <p className="text-xs text-slate-500">Participação no faturamento confirmado</p>
              </div>
              <div className="divide-y divide-slate-100">
                {metrics.topCompanies.map((entry) => {
                  const pct =
                    metrics.totalRevenue > 0
                      ? Math.round((entry.revenue / maxCompanyRevenue) * 100)
                      : Math.round((entry.units / Math.max(1, metrics.totalUnits)) * 100);

                  return (
                    <div
                      key={entry.company.id}
                      className="px-5 py-3.5 hover:bg-slate-50/60 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={entry.company.logoUrl}
                            name={entry.company.name}
                            size="sm"
                          />
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {entry.company.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums text-xs">
                          <span className="text-slate-600">{entry.ordersCount} ped.</span>
                          <span className="text-sm font-semibold text-slate-900">
                            {entry.revenue.toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-900 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
};

export default Reports;
