import React, { useState, useMemo, useEffect } from 'react';
import { Company, Ingredient, Product, Recipe, SystemSettings } from '../types';
import Card from './common/Card';
import Avatar from './common/Avatar';
import { ChartBarIcon, DocumentTextIcon, XMarkIcon, ArrowPathIcon } from './Icons';
import MonthlyClosingReport from './MonthlyClosingReport';
import CostAnalysisReport from './CostAnalysisReport';

export type ReportsTab = 'overview' | 'monthly-closing';
type OverviewDashboard = 'sales' | 'product-costs';

interface ReportsProps {
  companies: Company[];
  products: Product[];
  recipes?: Recipe[];
  ingredients?: Ingredient[];
  settings: SystemSettings;
  initialTab?: ReportsTab;
  initialCompanyId?: string | null;
}

type PeriodFilter = '7d' | 'month' | '30d' | 'all';
type ChartMetric = 'revenue' | 'units';
type ChannelKey = 'morning' | 'afternoon' | 'door';

interface OrderFlatRow {
  orderId: string;
  date: string;
  channel: ChannelKey;
  company: Company;
  items: { productName: string; quantity: number; revenue: number }[];
}

const CHANNEL_META: Record<ChannelKey, { label: string; color: string }> = {
  morning: { label: 'Manhã', color: '#ea580c' },
  afternoon: { label: 'Tarde', color: '#0f172a' },
  door: { label: 'Venda na Porta', color: '#f59e0b' },
};

const Reports: React.FC<ReportsProps> = ({
  companies,
  products,
  recipes = [],
  ingredients = [],
  settings,
  initialTab = 'overview',
  initialCompanyId = null,
}) => {
  const [activeTab, setActiveTab] = useState<ReportsTab>(initialTab);
  const [selectedDashboard, setSelectedDashboard] = useState<OverviewDashboard>('sales');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('30d');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('revenue');

  // Power BI Cross-Filter State
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<ChannelKey | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  // Hover State for Rich Tooltips
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [hoveredChannel, setHoveredChannel] = useState<ChannelKey | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, initialCompanyId]);

  // Clear stale date filter when period changes
  useEffect(() => {
    setSelectedDate(null);
  }, [periodFilter]);

  const clearAllFilters = () => {
    setSelectedDate(null);
    setSelectedChannel(null);
    setSelectedProduct(null);
    setSelectedClientId(null);
  };

  const hasActiveFilters = Boolean(
    selectedDate || selectedChannel || selectedProduct || selectedClientId
  );

  const formatLocalDate = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatShortDate = (dateStr: string) => {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}`;
  };

  const formatFullDate = (dateStr: string) => {
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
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

  // Base confirmed orders within selected period
  const periodOrders = useMemo<OrderFlatRow[]>(() => {
    const rows: OrderFlatRow[] = [];
    companies.forEach((company) => {
      company.orders.forEach((order) => {
        if (order.status !== 'confirmed' || order.isBalancePaymentOnly) return;
        const orderDate = order.date.split('T')[0];
        if (startDateStr && orderDate < startDateStr) return;
        if (endDateStr && orderDate > endDateStr) return;

        const channel: ChannelKey = order.isDoorSale
          ? 'door'
          : order.period === 'afternoon'
            ? 'afternoon'
            : 'morning';

        rows.push({
          orderId: order.id,
          date: orderDate,
          channel,
          company,
          items: order.items.map((item) => ({
            productName: item.productName,
            quantity: item.quantity,
            revenue: item.quantity * (item.price || 0),
          })),
        });
      });
    });
    return rows;
  }, [companies, startDateStr, endDateStr]);

  // Helper to filter orders by any subset of BI dimensions
  const filterOrders = (
    rows: OrderFlatRow[],
    opts: {
      date?: string | null;
      channel?: ChannelKey | null;
      product?: string | null;
      clientId?: string | null;
    }
  ) => {
    const result: {
      orderId: string;
      date: string;
      channel: ChannelKey;
      company: Company;
      items: { productName: string; quantity: number; revenue: number }[];
    }[] = [];

    for (const row of rows) {
      if (opts.date && row.date !== opts.date) continue;
      if (opts.channel && row.channel !== opts.channel) continue;
      if (opts.clientId && row.company.id !== opts.clientId) continue;

      const matchedItems = opts.product
        ? row.items.filter((it) => it.productName === opts.product)
        : row.items;

      if (matchedItems.length === 0) continue;
      result.push({ ...row, items: matchedItems });
    }
    return result;
  };

  // Unfiltered period totals (for Power BI "% of total" context when sliced)
  const periodTotals = useMemo(() => {
    let revenue = 0;
    let units = 0;
    const orders = periodOrders.length;
    periodOrders.forEach((o) => {
      o.items.forEach((it) => {
        revenue += it.revenue;
        units += it.quantity;
      });
    });
    return { revenue, units, orders };
  }, [periodOrders]);

  // 1) KPI totals: apply ALL active filters
  const kpiMetrics = useMemo(() => {
    const filtered = filterOrders(periodOrders, {
      date: selectedDate,
      channel: selectedChannel,
      product: selectedProduct,
      clientId: selectedClientId,
    });
    let totalRevenue = 0;
    let totalUnits = 0;
    const totalOrders = filtered.length;
    filtered.forEach((o) => {
      o.items.forEach((it) => {
        totalRevenue += it.revenue;
        totalUnits += it.quantity;
      });
    });
    const avgTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    return { totalRevenue, totalOrders, totalUnits, avgTicket };
  }, [periodOrders, selectedDate, selectedChannel, selectedProduct, selectedClientId]);

  // 2) Daily Evolution Series: apply channel + product + client filters (keep all dates clickable!)
  const dailySeries = useMemo(() => {
    const filtered = filterOrders(periodOrders, {
      date: null,
      channel: selectedChannel,
      product: selectedProduct,
      clientId: selectedClientId,
    });
    const map: Record<string, { date: string; revenue: number; units: number; orders: number }> = {};
    filtered.forEach((o) => {
      if (!map[o.date]) {
        map[o.date] = { date: o.date, revenue: 0, units: 0, orders: 0 };
      }
      map[o.date].orders += 1;
      o.items.forEach((it) => {
        map[o.date].revenue += it.revenue;
        map[o.date].units += it.quantity;
      });
    });
    return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
  }, [periodOrders, selectedChannel, selectedProduct, selectedClientId]);

  // 3) Channel Donut Series: apply date + product + client filters (keep all channels clickable!)
  const channelSeries = useMemo(() => {
    const filtered = filterOrders(periodOrders, {
      date: selectedDate,
      channel: null,
      product: selectedProduct,
      clientId: selectedClientId,
    });
    const stats: Record<
      ChannelKey,
      { key: ChannelKey; label: string; color: string; orders: number; units: number; revenue: number }
    > = {
      morning: { key: 'morning', ...CHANNEL_META.morning, orders: 0, units: 0, revenue: 0 },
      afternoon: { key: 'afternoon', ...CHANNEL_META.afternoon, orders: 0, units: 0, revenue: 0 },
      door: { key: 'door', ...CHANNEL_META.door, orders: 0, units: 0, revenue: 0 },
    };
    filtered.forEach((o) => {
      stats[o.channel].orders += 1;
      o.items.forEach((it) => {
        stats[o.channel].units += it.quantity;
        stats[o.channel].revenue += it.revenue;
      });
    });
    const list = (['morning', 'afternoon', 'door'] as ChannelKey[])
      .map((k) => stats[k])
      .filter((c) => c.orders > 0);
    const totalOrdersInDonut = list.reduce((s, c) => s + c.orders, 0);
    return { list, totalOrdersInDonut };
  }, [periodOrders, selectedDate, selectedProduct, selectedClientId]);

  // 4) Top Products: apply date + channel + client filters (keep all products clickable!)
  const topProducts = useMemo(() => {
    const filtered = filterOrders(periodOrders, {
      date: selectedDate,
      channel: selectedChannel,
      product: null,
      clientId: selectedClientId,
    });
    const map: Record<string, { quantity: number; revenue: number; orders: number }> = {};
    filtered.forEach((o) => {
      const seenInOrder = new Set<string>();
      o.items.forEach((it) => {
        if (!map[it.productName]) {
          map[it.productName] = { quantity: 0, revenue: 0, orders: 0 };
        }
        map[it.productName].quantity += it.quantity;
        map[it.productName].revenue += it.revenue;
        if (!seenInOrder.has(it.productName)) {
          map[it.productName].orders += 1;
          seenInOrder.add(it.productName);
        }
      });
    });
    return Object.entries(map)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.quantity - a.quantity);
  }, [periodOrders, selectedDate, selectedChannel, selectedClientId]);

  // 5) Top Clients: apply date + channel + product filters (keep all clients clickable!)
  const topCompanies = useMemo(() => {
    const filtered = filterOrders(periodOrders, {
      date: selectedDate,
      channel: selectedChannel,
      product: selectedProduct,
      clientId: null,
    });
    const map = new Map<
      string,
      { company: Company; ordersCount: number; revenue: number; units: number }
    >();
    filtered.forEach((o) => {
      const existing = map.get(o.company.id) || {
        company: o.company,
        ordersCount: 0,
        revenue: 0,
        units: 0,
      };
      existing.ordersCount += 1;
      o.items.forEach((it) => {
        existing.revenue += it.revenue;
        existing.units += it.quantity;
      });
      map.set(o.company.id, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [periodOrders, selectedDate, selectedChannel, selectedProduct]);

  const effectiveMetric: ChartMetric =
    chartMetric === 'revenue' && kpiMetrics.totalRevenue === 0 && kpiMetrics.totalUnits > 0
      ? 'units'
      : chartMetric;

  const maxDailyValue = useMemo(() => {
    if (dailySeries.length === 0) return 1;
    const rawMax = Math.max(
      ...dailySeries.map((d) => (effectiveMetric === 'revenue' ? d.revenue : d.units))
    );
    return rawMax > 0 ? rawMax : 1;
  }, [dailySeries, effectiveMetric]);

  const maxProductQty = useMemo(
    () => Math.max(1, ...topProducts.map((p) => p.quantity)),
    [topProducts]
  );

  const maxCompanyRevenue = useMemo(
    () => Math.max(1, ...topCompanies.map((c) => c.revenue)),
    [topCompanies]
  );

  const totalProductsUnits = useMemo(
    () => topProducts.reduce((s, p) => s + p.quantity, 0),
    [topProducts]
  );

  const totalCompaniesRevenue = useMemo(
    () => topCompanies.reduce((s, c) => s + c.revenue, 0),
    [topCompanies]
  );

  // SVG Bar Chart geometry
  const chartW = 640;
  const chartH = 224;
  const padL = 58;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const dailyCount = dailySeries.length;
  const slotW = dailyCount > 0 ? plotW / dailyCount : plotW;
  const barW = Math.min(40, Math.max(10, slotW * 0.56));
  const labelStep = dailyCount > 12 ? Math.ceil(dailyCount / 8) : 1;

  // Donut Chart geometry
  const donutSize = 160;
  const donutStroke = 23;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  let cumulativeOffset = 0;
  const donutSegments = channelSeries.list.map((ch) => {
    const share =
      channelSeries.totalOrdersInDonut > 0 ? ch.orders / channelSeries.totalOrdersInDonut : 0;
    const gap = channelSeries.list.length > 1 ? 3 : 0;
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

  const hoveredDay = hoveredDayIdx !== null ? dailySeries[hoveredDayIdx] : null;
  const activeChannelInspect = hoveredChannel || selectedChannel;
  const inspectedChannelObj = activeChannelInspect
    ? donutSegments.find((c) => c.key === activeChannelInspect) || null
    : null;

  const selectedClientName = selectedClientId
    ? companies.find((c) => c.id === selectedClientId)?.name || 'Cliente'
    : null;

  const revenueSharePct =
    hasActiveFilters && periodTotals.revenue > 0
      ? (kpiMetrics.totalRevenue / periodTotals.revenue) * 100
      : null;
  const ordersSharePct =
    hasActiveFilters && periodTotals.orders > 0
      ? (kpiMetrics.totalOrders / periodTotals.orders) * 100
      : null;
  const unitsSharePct =
    hasActiveFilters && periodTotals.units > 0
      ? (kpiMetrics.totalUnits / periodTotals.units) * 100
      : null;

  return (
    <div className="space-y-5 animate-fade-in">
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
          {/* Dashboard Selector Dropdown + Client Filter + Period Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <label
                  htmlFor="reports-dashboard-select"
                  className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0"
                >
                  Dashboard:
                </label>
                <select
                  id="reports-dashboard-select"
                  value={selectedDashboard}
                  onChange={(e) => setSelectedDashboard(e.target.value as OverviewDashboard)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer"
                >
                  <option value="sales">Vendas e Produção</option>
                  <option value="product-costs">Preço de Custo dos Produtos</option>
                </select>
              </div>

              <div className="flex items-center gap-2.5 min-w-0">
                <label
                  htmlFor="reports-client-filter"
                  className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0"
                >
                  Cliente:
                </label>
                <select
                  id="reports-client-filter"
                  value={selectedClientId || ''}
                  onChange={(e) => setSelectedClientId(e.target.value || null)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer max-w-[240px] truncate"
                >
                  <option value="">Todos os clientes</option>
                  {[...companies]
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {selectedDashboard === 'sales' && (
              <div className="flex flex-wrap items-center gap-1 self-start lg:self-auto">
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
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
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

          {selectedDashboard === 'product-costs' ? (
            <CostAnalysisReport
              products={products}
              recipes={recipes}
              ingredients={ingredients}
              companies={companies}
              selectedClientId={selectedClientId}
              onClearClient={() => setSelectedClientId(null)}
            />
          ) : (
            <>
              {/* Active Cross-Filter Slicer Bar */}
              {hasActiveFilters ? (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-orange-50/60 border border-orange-200/80 rounded-xl px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-orange-900 mr-1">Filtros ativos:</span>
                    {selectedDate && (
                      <button
                        type="button"
                        onClick={() => setSelectedDate(null)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-md text-slate-800 hover:border-orange-400 transition-colors cursor-pointer"
                      >
                        <span className="text-slate-500">Data:</span>
                        <strong className="font-mono">{formatFullDate(selectedDate)}</strong>
                        <XMarkIcon className="h-3.5 w-3.5 text-slate-400 hover:text-orange-600" />
                      </button>
                    )}
                    {selectedChannel && (
                      <button
                        type="button"
                        onClick={() => setSelectedChannel(null)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-md text-slate-800 hover:border-orange-400 transition-colors cursor-pointer"
                      >
                        <span className="text-slate-500">Canal:</span>
                        <strong>{CHANNEL_META[selectedChannel].label}</strong>
                        <XMarkIcon className="h-3.5 w-3.5 text-slate-400 hover:text-orange-600" />
                      </button>
                    )}
                    {selectedProduct && (
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(null)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-md text-slate-800 hover:border-orange-400 transition-colors cursor-pointer"
                      >
                        <span className="text-slate-500">Produto:</span>
                        <strong>{selectedProduct}</strong>
                        <XMarkIcon className="h-3.5 w-3.5 text-slate-400 hover:text-orange-600" />
                      </button>
                    )}
                    {selectedClientName && (
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(null)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-md text-slate-800 hover:border-orange-400 transition-colors cursor-pointer"
                      >
                        <span className="text-slate-500">Cliente:</span>
                        <strong>{selectedClientName}</strong>
                        <XMarkIcon className="h-3.5 w-3.5 text-slate-400 hover:text-orange-600" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:text-orange-900 hover:bg-orange-100/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowPathIcon className="h-3.5 w-3.5" />
                    Limpar filtros
                  </button>
                </div>
              ) : (
                periodTotals.orders > 0 && (
                  <p className="text-xs text-slate-500 px-1">
                    Dica: clique em qualquer barra, fatia, produto ou cliente abaixo para cruzar e filtrar todos os gráficos em tempo real.
                  </p>
                )
              )}

              {/* KPI Summary Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-5">
                  <p className="text-xs font-medium text-slate-500">Faturamento Confirmado</p>
                  <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiMetrics.totalRevenue.toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}
                  </p>
                  {revenueSharePct !== null && (
                    <p className="text-[11px] font-mono tabular-nums text-orange-600 mt-1">
                      {revenueSharePct.toFixed(1).replace('.', ',')}% do período
                    </p>
                  )}
                </Card>

                <Card className="p-5">
                  <p className="text-xs font-medium text-slate-500">Pedidos Confirmados</p>
                  <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiMetrics.totalOrders}
                  </p>
                  {ordersSharePct !== null && (
                    <p className="text-[11px] font-mono tabular-nums text-orange-600 mt-1">
                      {ordersSharePct.toFixed(1).replace('.', ',')}% do período
                    </p>
                  )}
                </Card>

                <Card className="p-5">
                  <p className="text-xs font-medium text-slate-500">Itens Produzidos</p>
                  <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiMetrics.totalUnits.toLocaleString('pt-BR')}
                  </p>
                  {unitsSharePct !== null && (
                    <p className="text-[11px] font-mono tabular-nums text-orange-600 mt-1">
                      {unitsSharePct.toFixed(1).replace('.', ',')}% do período
                    </p>
                  )}
                </Card>

                <Card className="p-5">
                  <p className="text-xs font-medium text-slate-500">Ticket Médio</p>
                  <p className="text-2xl font-display font-semibold text-slate-900 font-mono tabular-nums mt-1.5">
                    {kpiMetrics.avgTicket.toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}
                  </p>
                  {hasActiveFilters && (
                    <p className="text-[11px] text-slate-400 mt-1">Recalculado pelo filtro</p>
                  )}
                </Card>
              </div>

              {periodTotals.orders === 0 ? (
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
                              ? 'Faturamento por data · clique em uma barra para filtrar o dia'
                              : 'Unidades produzidas por data · clique em uma barra para filtrar o dia'}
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

                      {dailySeries.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center py-14 text-xs text-slate-400">
                          Nenhum dado diário para a combinação de filtros selecionada.
                        </div>
                      ) : (
                        <div className="relative flex-1 min-h-[225px]">
                          {/* Anchored Power BI Floating Tooltip */}
                          {hoveredDay && hoveredDayIdx !== null && (
                            <div
                              className="pointer-events-none absolute top-0 z-20 px-3 py-2 bg-slate-900 text-white rounded-lg shadow-lg text-xs font-mono tabular-nums transition-opacity duration-150"
                              style={{
                                left: `${Math.min(
                                  78,
                                  Math.max(
                                    4,
                                    ((padL + slotW * hoveredDayIdx + slotW / 2) / chartW) * 100 - 12
                                  )
                                )}%`,
                              }}
                            >
                              <div className="flex items-center justify-between gap-4 border-b border-slate-700/80 pb-1 mb-1">
                                <span className="font-semibold text-orange-300">
                                  {formatFullDate(hoveredDay.date)}
                                </span>
                                <span className="text-[10px] font-sans text-slate-400">
                                  {selectedDate === hoveredDay.date
                                    ? 'Clique para remover'
                                    : 'Clique para filtrar'}
                                </span>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-semibold">
                                  {hoveredDay.revenue.toLocaleString('pt-BR', {
                                    style: 'currency',
                                    currency: 'BRL',
                                  })}
                                </span>
                                <span className="text-slate-300">
                                  {hoveredDay.units} un. · {hoveredDay.orders} ped.
                                </span>
                              </div>
                            </div>
                          )}

                          <svg
                            viewBox={`0 0 ${chartW} ${chartH}`}
                            className="w-full h-auto overflow-visible select-none mt-2"
                            role="img"
                            aria-label="Gráfico interativo de evolução diária de pedidos"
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

                            {/* Interactive Bars */}
                            {dailySeries.map((day, idx) => {
                              const val =
                                effectiveMetric === 'revenue' ? day.revenue : day.units;
                              const barHeight = Math.max(3, (val / maxDailyValue) * plotH);
                              const xCenter = padL + slotW * idx + slotW / 2;
                              const x = xCenter - barW / 2;
                              const y = padT + plotH - barHeight;
                              const isSelected = selectedDate === day.date;
                              const isHovered = hoveredDayIdx === idx;
                              const isDimmed =
                                (selectedDate !== null && !isSelected) ||
                                (selectedDate === null && hoveredDayIdx !== null && !isHovered);

                              return (
                                <g
                                  key={day.date}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`Filtrar data ${formatFullDate(day.date)}`}
                                  onMouseEnter={() => setHoveredDayIdx(idx)}
                                  onMouseLeave={() => setHoveredDayIdx(null)}
                                  onClick={() =>
                                    setSelectedDate((prev) =>
                                      prev === day.date ? null : day.date
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setSelectedDate((prev) =>
                                        prev === day.date ? null : day.date
                                      );
                                    }
                                  }}
                                  className="cursor-pointer outline-none"
                                >
                                  <rect
                                    x={padL + slotW * idx}
                                    y={padT}
                                    width={slotW}
                                    height={plotH + padB}
                                    fill={isHovered ? 'rgba(241,245,249,0.7)' : 'transparent'}
                                    rx={4}
                                  />
                                  <rect
                                    x={x}
                                    y={y}
                                    width={barW}
                                    height={barHeight}
                                    rx={4}
                                    className="transition-all duration-150"
                                    fill={
                                      isSelected
                                        ? '#c2410c'
                                        : isHovered
                                          ? '#ea580c'
                                          : '#f97316'
                                    }
                                    stroke={isSelected ? '#0f172a' : 'none'}
                                    strokeWidth={isSelected ? 1.5 : 0}
                                    opacity={isDimmed ? 0.3 : 1}
                                  />
                                  {(idx % labelStep === 0 ||
                                    idx === dailyCount - 1 ||
                                    isSelected) && (
                                    <text
                                      x={xCenter}
                                      y={chartH - 10}
                                      textAnchor="middle"
                                      className={`text-[10px] font-mono ${
                                        isSelected
                                          ? 'fill-slate-900 font-bold'
                                          : 'fill-slate-500'
                                      }`}
                                    >
                                      {formatShortDate(day.date)}
                                    </text>
                                  )}
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                      )}
                    </Card>

                    {/* Channel / Shift Breakdown Interactive Donut */}
                    <Card className="lg:col-span-4 p-5 flex flex-col justify-between">
                      <div>
                        <h3 className="text-sm font-display font-semibold text-slate-900">
                          Pedidos por Turno e Canal
                        </h3>
                        <p className="text-xs text-slate-500">
                          Clique em uma fatia ou legenda para filtrar
                        </p>
                      </div>

                      {donutSegments.length === 0 ? (
                        <div className="my-10 text-center text-xs text-slate-400">
                          Sem pedidos para os filtros ativos.
                        </div>
                      ) : (
                        <>
                          <div className="my-5 flex items-center justify-center">
                            <div className="relative flex items-center justify-center">
                              <svg
                                width={donutSize}
                                height={donutSize}
                                viewBox={`0 0 ${donutSize} ${donutSize}`}
                                className="-rotate-90 overflow-visible"
                                role="img"
                                aria-label="Gráfico interativo de distribuição por turno e canal"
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
                                  const isSelected = selectedChannel === seg.key;
                                  const isHovered = hoveredChannel === seg.key;
                                  const isDimmed =
                                    (selectedChannel !== null && !isSelected) ||
                                    (selectedChannel === null &&
                                      hoveredChannel !== null &&
                                      !isHovered);

                                  return (
                                    <circle
                                      key={seg.key}
                                      cx={donutSize / 2}
                                      cy={donutSize / 2}
                                      r={donutRadius}
                                      fill="none"
                                      stroke={seg.color}
                                      strokeWidth={
                                        isSelected || isHovered ? donutStroke + 5 : donutStroke
                                      }
                                      strokeDasharray={`${seg.dashLength} ${donutCircumference}`}
                                      strokeDashoffset={seg.dashOffset}
                                      strokeLinecap="butt"
                                      opacity={isDimmed ? 0.28 : 1}
                                      className="transition-all duration-150 cursor-pointer"
                                      onMouseEnter={() => setHoveredChannel(seg.key)}
                                      onMouseLeave={() => setHoveredChannel(null)}
                                      onClick={() =>
                                        setSelectedChannel((prev) =>
                                          prev === seg.key ? null : seg.key
                                        )
                                      }
                                    />
                                  );
                                })}
                              </svg>
                              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                                <span className="text-xl font-display font-bold text-slate-900 font-mono tabular-nums">
                                  {inspectedChannelObj
                                    ? inspectedChannelObj.orders
                                    : channelSeries.totalOrdersInDonut}
                                </span>
                                <span className="text-[11px] font-medium text-slate-600 leading-tight">
                                  {inspectedChannelObj ? inspectedChannelObj.label : 'Pedidos'}
                                </span>
                                {inspectedChannelObj && (
                                  <span className="text-[10px] font-mono tabular-nums text-orange-600 mt-0.5">
                                    {Math.round(inspectedChannelObj.share * 100)}% ·{' '}
                                    {inspectedChannelObj.revenue.toLocaleString('pt-BR', {
                                      style: 'currency',
                                      currency: 'BRL',
                                    })}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5 border-t border-slate-100 pt-3">
                            {donutSegments.map((seg) => {
                              const isSelected = selectedChannel === seg.key;
                              const isDimmed = selectedChannel !== null && !isSelected;
                              return (
                                <button
                                  key={seg.key}
                                  type="button"
                                  onMouseEnter={() => setHoveredChannel(seg.key)}
                                  onMouseLeave={() => setHoveredChannel(null)}
                                  onClick={() =>
                                    setSelectedChannel((prev) =>
                                      prev === seg.key ? null : seg.key
                                    )
                                  }
                                  className={`w-full flex items-center justify-between text-xs py-1.5 px-2 rounded-lg transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-orange-50 text-slate-900 font-semibold ring-1 ring-orange-300'
                                      : 'hover:bg-slate-50'
                                  } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                                      style={{ backgroundColor: seg.color }}
                                    />
                                    <span className="font-medium text-slate-800 truncate">
                                      {seg.label}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                                    <span className="text-slate-500">{seg.units} un.</span>
                                    <span className="font-semibold text-slate-900">
                                      {Math.round(seg.share * 100)}%
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </Card>
                  </div>

                  {/* Product & Client Cross-Filter Interactive Breakdowns */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Top Products */}
                    <Card className="overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-display font-semibold text-slate-900">
                            Desempenho por Produto
                          </h3>
                          <p className="text-xs text-slate-500">
                            Clique em um produto para filtrar clientes, turnos e datas
                          </p>
                        </div>
                        {selectedProduct && (
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(null)}
                            className="text-xs font-medium text-orange-600 hover:text-orange-800 whitespace-nowrap cursor-pointer"
                          >
                            Ver todos
                          </button>
                        )}
                      </div>
                      <div className="divide-y divide-slate-100">
                        {topProducts.length === 0 ? (
                          <div className="py-10 text-center text-xs text-slate-400">
                            Nenhum produto encontrado para os filtros ativos.
                          </div>
                        ) : (
                          topProducts.map((item) => {
                            const pct = Math.round((item.quantity / maxProductQty) * 100);
                            const sharePct =
                              totalProductsUnits > 0
                                ? ((item.quantity / totalProductsUnits) * 100).toFixed(1)
                                : '0.0';
                            const isSelected = selectedProduct === item.name;
                            const isDimmed = selectedProduct !== null && !isSelected;

                            return (
                              <button
                                key={item.name}
                                type="button"
                                onClick={() =>
                                  setSelectedProduct((prev) =>
                                    prev === item.name ? null : item.name
                                  )
                                }
                                className={`w-full text-left px-5 py-3.5 transition-all space-y-1.5 cursor-pointer ${
                                  isSelected
                                    ? 'bg-orange-50/75'
                                    : 'hover:bg-slate-50/80'
                                } ${isDimmed ? 'opacity-40 hover:opacity-80' : 'opacity-100'}`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`text-sm truncate ${
                                        isSelected
                                          ? 'font-bold text-orange-700'
                                          : 'font-medium text-slate-900'
                                      }`}
                                    >
                                      {item.name}
                                    </span>
                                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                                      · {sharePct.replace('.', ',')}%
                                    </span>
                                  </div>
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
                                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-200 ${
                                      isSelected ? 'bg-orange-700' : 'bg-orange-500'
                                    }`}
                                    style={{ width: `${Math.max(4, pct)}%` }}
                                  />
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </Card>

                    {/* Top Clients */}
                    <Card className="overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-display font-semibold text-slate-900">
                            Faturamento por Cliente
                          </h3>
                          <p className="text-xs text-slate-500">
                            Clique em um cliente para filtrar seus produtos e histórico
                          </p>
                        </div>
                        {selectedClientId && (
                          <button
                            type="button"
                            onClick={() => setSelectedClientId(null)}
                            className="text-xs font-medium text-orange-600 hover:text-orange-800 whitespace-nowrap cursor-pointer"
                          >
                            Ver todos
                          </button>
                        )}
                      </div>
                      <div className="divide-y divide-slate-100">
                        {topCompanies.length === 0 ? (
                          <div className="py-10 text-center text-xs text-slate-400">
                            Nenhum cliente encontrado para os filtros ativos.
                          </div>
                        ) : (
                          topCompanies.map((entry) => {
                            const pct =
                              totalCompaniesRevenue > 0
                                ? Math.round((entry.revenue / maxCompanyRevenue) * 100)
                                : Math.round(
                                    (entry.units /
                                      Math.max(
                                        1,
                                        topCompanies.reduce((s, c) => s + c.units, 0)
                                      )) *
                                      100
                                  );
                            const sharePct =
                              totalCompaniesRevenue > 0
                                ? ((entry.revenue / totalCompaniesRevenue) * 100).toFixed(1)
                                : '0.0';
                            const isSelected = selectedClientId === entry.company.id;
                            const isDimmed = selectedClientId !== null && !isSelected;

                            return (
                              <button
                                key={entry.company.id}
                                type="button"
                                onClick={() =>
                                  setSelectedClientId((prev) =>
                                    prev === entry.company.id ? null : entry.company.id
                                  )
                                }
                                className={`w-full text-left px-5 py-3.5 transition-all space-y-1.5 cursor-pointer ${
                                  isSelected
                                    ? 'bg-orange-50/75'
                                    : 'hover:bg-slate-50/80'
                                } ${isDimmed ? 'opacity-40 hover:opacity-80' : 'opacity-100'}`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <Avatar
                                      src={entry.company.logoUrl}
                                      name={entry.company.name}
                                      size="sm"
                                    />
                                    <span
                                      className={`text-sm truncate ${
                                        isSelected
                                          ? 'font-bold text-orange-700'
                                          : 'font-medium text-slate-900'
                                      }`}
                                    >
                                      {entry.company.name}
                                    </span>
                                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                                      · {sharePct.replace('.', ',')}%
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
                                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-200 ${
                                      isSelected ? 'bg-orange-600' : 'bg-slate-900'
                                    }`}
                                    style={{ width: `${Math.max(4, pct)}%` }}
                                  />
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </Card>
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};

export default Reports;
