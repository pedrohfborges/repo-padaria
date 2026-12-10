import React, { useMemo, useState } from 'react';
import { Company, Ingredient, Product, Recipe } from '../types';
import {
  calculateRecipeCost,
  findRecipeForProduct,
  formatCurrencyBRL,
  formatSmartUnitCost,
} from '../src/lib/ingredientCosting';
import { getEffectiveOrderUnitPrice, getProductGramsPerUnit } from '../src/lib/pricing';
import { ArrowPathIcon, ChartBarIcon, TagIcon, XMarkIcon } from './Icons';

interface CostAnalysisReportProps {
  products: Product[];
  recipes: Recipe[];
  ingredients: Ingredient[];
  companies: Company[];
  selectedClientId?: string | null;
  onClearClient?: () => void;
}

type MarginTierFilter = 'all' | 'high' | 'mid' | 'low';

const CostAnalysisReport: React.FC<CostAnalysisReportProps> = ({
  products,
  recipes,
  ingredients,
  companies,
  selectedClientId = null,
  onClearClient,
}) => {
  // Product Costs BI Interactive State
  const [costChartMode, setCostChartMode] = useState<'unit' | 'kg'>('unit');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [marginTierFilter, setMarginTierFilter] = useState<MarginTierFilter>('all');
  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);

  const selectedClient = useMemo(
    () => (selectedClientId ? companies.find((c) => c.id === selectedClientId) || null : null),
    [companies, selectedClientId]
  );

  const productCostRows = useMemo(() => {
    const targetCompanies = selectedClient ? [selectedClient] : companies;
    const clientHasConfiguredProducts = Boolean(
      selectedClient?.productSettings?.some((s) => s.buys)
    );

    const rows = products.map((product) => {
      const recipe = findRecipeForProduct(product, recipes);
      const costInfo = recipe ? calculateRecipeCost(recipe, ingredients) : null;
      const grams = getProductGramsPerUnit(product);
      const costPerKg =
        costInfo && grams > 0 ? costInfo.unitCost / (grams / 1000) : null;

      const clientUnitPrices: number[] = [];
      let clientBuysProduct = !selectedClient;
      targetCompanies.forEach((company) => {
        const setting = company.productSettings?.find(
          (s) => s.productId === product.id && s.buys
        );
        if (setting) {
          clientBuysProduct = true;
          if (setting.price > 0) {
            const effective = getEffectiveOrderUnitPrice(setting, product);
            if (effective > 0) clientUnitPrices.push(effective);
          }
        }
      });

      const avgSalePrice =
        clientUnitPrices.length > 0
          ? clientUnitPrices.reduce((sum, v) => sum + v, 0) / clientUnitPrices.length
          : null;

      const avgSalePricePerKg =
        avgSalePrice !== null && grams > 0 ? avgSalePrice / (grams / 1000) : null;

      const marginPct =
        costInfo && avgSalePrice && avgSalePrice > 0
          ? ((avgSalePrice - costInfo.unitCost) / avgSalePrice) * 100
          : null;

      const unitProfit =
        costInfo && avgSalePrice !== null ? avgSalePrice - costInfo.unitCost : null;

      const marginTier: Exclude<MarginTierFilter, 'all'> | null =
        marginPct === null
          ? null
          : marginPct >= 50
            ? 'high'
            : marginPct >= 25
              ? 'mid'
              : 'low';

      return {
        product,
        recipe,
        costInfo,
        costPerKg,
        avgSalePrice,
        avgSalePricePerKg,
        marginPct,
        unitProfit,
        marginTier,
        clientBuysProduct,
      };
    });

    if (selectedClient && clientHasConfiguredProducts) {
      return rows.filter((r) => r.clientBuysProduct);
    }
    return rows;
  }, [products, recipes, ingredients, companies, selectedClient]);

  // Apply margin tier slicer to Product Costs views
  const filteredProductRows = useMemo(() => {
    if (marginTierFilter === 'all') return productCostRows;
    return productCostRows.filter((r) => r.marginTier === marginTierFilter);
  }, [productCostRows, marginTierFilter]);

  const selectedProductRow = useMemo(() => {
    if (!selectedProductId) return null;
    return productCostRows.find((r) => r.product.id === selectedProductId) || null;
  }, [productCostRows, selectedProductId]);

  const activeKpiRows = selectedProductRow ? [selectedProductRow] : filteredProductRows;

  const productsWithCost = activeKpiRows.filter((r) => r.costInfo !== null);
  const avgMargin = useMemo(() => {
    const valid = activeKpiRows.filter((r) => r.marginPct !== null);
    if (valid.length === 0) return null;
    return valid.reduce((sum, r) => sum + (r.marginPct || 0), 0) / valid.length;
  }, [activeKpiRows]);

  const avgUnitCost = useMemo(() => {
    if (productsWithCost.length === 0) return null;
    return (
      productsWithCost.reduce((sum, r) => sum + (r.costInfo?.unitCost || 0), 0) /
      productsWithCost.length
    );
  }, [productsWithCost]);

  const avgUnitProfit = useMemo(() => {
    const valid = activeKpiRows.filter((r) => r.unitProfit !== null);
    if (valid.length === 0) return null;
    return valid.reduce((sum, r) => sum + (r.unitProfit || 0), 0) / valid.length;
  }, [activeKpiRows]);

  const productChartData = useMemo(() => {
    return filteredProductRows
      .filter((r) => r.costInfo !== null || r.avgSalePrice !== null)
      .map((r) => {
        const costVal =
          costChartMode === 'unit' ? r.costInfo?.unitCost ?? 0 : r.costPerKg ?? 0;
        const saleVal =
          costChartMode === 'unit' ? r.avgSalePrice ?? 0 : r.avgSalePricePerKg ?? 0;
        return {
          id: r.product.id,
          name: r.product.name,
          costVal,
          saleVal,
          marginPct: r.marginPct,
          unitProfit: r.unitProfit,
        };
      });
  }, [filteredProductRows, costChartMode]);

  const maxProductChartVal = Math.max(
    0.01,
    ...productChartData.flatMap((d) => [d.costVal, d.saleVal])
  );

  const hoveredProductItem = hoveredProductId
    ? productChartData.find((p) => p.id === hoveredProductId) || null
    : null;

  const hasProductFilters = Boolean(selectedProductId || marginTierFilter !== 'all');
  const clearProductFilters = () => {
    setSelectedProductId(null);
    setMarginTierFilter('all');
  };

  const marginTierLabels: Record<MarginTierFilter, string> = {
    all: 'Todas as margens',
    high: 'Alta (≥ 50%)',
    mid: 'Média (25–49%)',
    low: 'Baixa (< 25%)',
  };

  return (
    <div className="space-y-5">
      {/* =====================================================================
          PRODUCT COSTS INTERACTIVE BI DASHBOARD
      ====================================================================== */}
      <>
          {/* Slicer Bar + Margin Tier Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todas as margens' },
                  { id: 'high', label: 'Alta ≥ 50%' },
                  { id: 'mid', label: 'Média 25–49%' },
                  { id: 'low', label: 'Baixa < 25%' },
                ] as const
              ).map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => {
                    setMarginTierFilter(tier.id);
                    setSelectedProductId(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                    marginTierFilter === tier.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>

            {hasProductFilters ? (
              <button
                type="button"
                onClick={clearProductFilters}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-50 rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                Limpar seleção
              </button>
            ) : (
              <span className="text-xs text-slate-500">
                Clique em qualquer barra ou linha para abrir a composição de custo da receita
              </span>
            )}
          </div>

          {/* Active Client / Product Filter Strip */}
          {(selectedProductRow || selectedClient) && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-orange-50/70 border border-orange-200/80 rounded-xl px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-orange-900">Filtros ativos:</span>
                {selectedClient && (
                  <button
                    type="button"
                    onClick={() => onClearClient?.()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-md text-slate-900 hover:border-orange-400 cursor-pointer"
                  >
                    <span className="text-slate-500">Cliente:</span>
                    <strong>{selectedClient.name}</strong>
                    <XMarkIcon className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                )}
                {selectedProductRow && (
                  <button
                    type="button"
                    onClick={() => setSelectedProductId(null)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-orange-200 rounded-md text-slate-900 hover:border-orange-400 cursor-pointer"
                  >
                    <span className="text-slate-500">Produto:</span>
                    <strong>{selectedProductRow.product.name}</strong>
                    <XMarkIcon className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                )}
                {marginTierFilter !== 'all' && (
                  <span className="text-slate-600">· Faixa: {marginTierLabels[marginTierFilter]}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  clearProductFilters();
                  onClearClient?.();
                }}
                className="inline-flex items-center gap-1 text-orange-700 hover:text-orange-900 font-semibold cursor-pointer"
              >
                <ArrowPathIcon className="h-3.5 w-3.5" />
                Limpar filtros
              </button>
            </div>
          )}

          {/* Dynamic KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {selectedProductRow ? 'Custo Unitário' : 'Custo Unitário Médio'}
              </p>
              <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                {avgUnitCost !== null ? `${formatSmartUnitCost(avgUnitCost)} / un` : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {selectedProductRow ? 'Lucro Bruto / un' : 'Lucro Bruto Médio / un'}
              </p>
              <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                {avgUnitProfit !== null ? formatSmartUnitCost(avgUnitProfit) : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">
                {selectedProductRow ? 'Margem Bruta' : 'Margem Bruta Média'}
              </p>
              <p
                className={`text-xl font-mono tabular-nums font-bold mt-1 ${
                  avgMargin === null
                    ? 'text-slate-400'
                    : avgMargin >= 50
                      ? 'text-emerald-700'
                      : avgMargin >= 25
                        ? 'text-orange-600'
                        : 'text-red-600'
                }`}
              >
                {avgMargin !== null ? `${avgMargin.toFixed(1).replace('.', ',')}%` : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">Produtos no Recorte</p>
              <p className="text-xl font-mono tabular-nums font-bold text-slate-900 mt-1">
                {productsWithCost.length} / {activeKpiRows.length}
              </p>
            </div>
          </div>

          {/* Product Cost Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Interactive Grouped Bar Chart: Cost vs Average Sale Price */}
            <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    {selectedClient ? `Custo vs. Preço (${selectedClient.name})` : 'Custo vs. Venda Média'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Clique em um produto para detalhar a composição da receita ({costChartMode === 'unit' ? 'R$ / un' : 'R$ / kg'})
                  </p>
                </div>

                <div className="flex items-center gap-4 border-b border-slate-200 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setCostChartMode('unit')}
                    className={`pb-1.5 text-xs whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                      costChartMode === 'unit'
                        ? 'border-orange-600 text-orange-600 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Por Unidade
                  </button>
                  <button
                    type="button"
                    onClick={() => setCostChartMode('kg')}
                    className={`pb-1.5 text-xs whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                      costChartMode === 'kg'
                        ? 'border-orange-600 text-orange-600 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
                    }`}
                  >
                    Por Kg
                  </button>
                </div>
              </div>

              {/* Legend + Interactive Hover Readout */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 min-h-[28px]">
                <div className="flex items-center gap-4 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-orange-600" />
                    Preço de Custo
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-slate-900" />
                    Venda Média
                  </span>
                </div>

                {hoveredProductItem && (
                  <div className="px-2.5 py-1 bg-slate-900 text-white rounded-md text-[11px] font-mono tabular-nums inline-flex items-center gap-2.5">
                    <span className="font-sans font-semibold text-orange-300">
                      {hoveredProductItem.name}
                    </span>
                    <span>
                      Custo:{' '}
                      {costChartMode === 'unit'
                        ? formatSmartUnitCost(hoveredProductItem.costVal)
                        : formatCurrencyBRL(hoveredProductItem.costVal)}
                    </span>
                    {hoveredProductItem.saleVal > 0 && (
                      <span>Venda: {formatCurrencyBRL(hoveredProductItem.saleVal)}</span>
                    )}
                    {hoveredProductItem.marginPct !== null && (
                      <span className="text-emerald-300">
                        {hoveredProductItem.marginPct.toFixed(1).replace('.', ',')}%
                      </span>
                    )}
                  </div>
                )}
              </div>

              {productChartData.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-slate-400">
                  Nenhum produto com custo/venda neste filtro.
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-end">
                  <div className="h-56 flex items-end justify-around gap-3 pt-6 pb-2 border-b border-slate-100 overflow-x-auto">
                    {productChartData.map((item) => {
                      const costPct =
                        item.costVal > 0 ? Math.max(6, (item.costVal / maxProductChartVal) * 100) : 0;
                      const salePct =
                        item.saleVal > 0 ? Math.max(6, (item.saleVal / maxProductChartVal) * 100) : 0;
                      const isSelected = selectedProductId === item.id;
                      const isHovered = hoveredProductId === item.id;
                      const isDimmed = selectedProductId !== null && !isSelected;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setHoveredProductId(item.id)}
                          onMouseLeave={() => setHoveredProductId(null)}
                          onClick={() =>
                            setSelectedProductId((prev) => (prev === item.id ? null : item.id))
                          }
                          className={`flex flex-col items-center min-w-[78px] flex-1 max-w-[128px] h-full justify-end px-1.5 py-1 rounded-lg transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-orange-50/80 ring-1 ring-orange-300'
                              : isHovered
                                ? 'bg-slate-50'
                                : ''
                          } ${isDimmed ? 'opacity-35 hover:opacity-80' : 'opacity-100'}`}
                        >
                          <div className="w-full h-40 flex items-end justify-center gap-2">
                            {/* Cost Bar */}
                            <div className="flex flex-col items-center justify-end h-full w-7">
                              {item.costVal > 0 && (
                                <span
                                  className={`text-[10px] font-mono tabular-nums mb-1 whitespace-nowrap ${
                                    isSelected || isHovered
                                      ? 'text-orange-700 font-bold'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {costChartMode === 'unit'
                                    ? formatSmartUnitCost(item.costVal).replace('R$\u00a0', '')
                                    : formatCurrencyBRL(item.costVal).replace('R$\u00a0', '')}
                                </span>
                              )}
                              <div
                                className="w-full bg-orange-600 rounded-t-md transition-all duration-200"
                                style={{ height: `${costPct}%` }}
                              />
                            </div>

                            {/* Sale Bar */}
                            <div className="flex flex-col items-center justify-end h-full w-7">
                              {item.saleVal > 0 && (
                                <span
                                  className={`text-[10px] font-mono tabular-nums mb-1 whitespace-nowrap ${
                                    isSelected || isHovered
                                      ? 'text-slate-900 font-bold'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {formatCurrencyBRL(item.saleVal).replace('R$\u00a0', '')}
                                </span>
                              )}
                              <div
                                className="w-full bg-slate-900 rounded-t-md transition-all duration-200"
                                style={{ height: `${salePct}%` }}
                              />
                            </div>
                          </div>

                          <span
                            className={`mt-2 text-[11px] truncate max-w-full text-center ${
                              isSelected ? 'font-bold text-orange-700' : 'font-medium text-slate-700'
                            }`}
                            title={item.name}
                          >
                            {item.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Horizontal Bar Chart: Margin % per Product */}
            <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl p-5 flex flex-col">
              <div className="mb-4">
                <h3 className="text-sm font-display font-semibold text-slate-900">
                  Margem Bruta por Produto
                </h3>
                <p className="text-xs text-slate-500">
                  Clique em uma barra para destacar e abrir o detalhamento
                </p>
              </div>

              {filteredProductRows.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-slate-400">
                  Nenhum produto nesta faixa de margem.
                </div>
              ) : (
                <div className="space-y-2 flex-1">
                  {filteredProductRows.map(({ product, costInfo, marginPct }) => {
                    const barWidth =
                      marginPct !== null ? Math.max(4, Math.min(100, marginPct)) : 0;
                    const barColor =
                      marginPct === null
                        ? 'bg-slate-200'
                        : marginPct >= 50
                          ? 'bg-emerald-600'
                          : marginPct >= 25
                            ? 'bg-orange-500'
                            : 'bg-red-500';
                    const isSelected = selectedProductId === product.id;
                    const isDimmed = selectedProductId !== null && !isSelected;

                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() =>
                          setSelectedProductId((prev) =>
                            prev === product.id ? null : product.id
                          )
                        }
                        className={`w-full text-left p-2 rounded-lg transition-all space-y-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-orange-50/80 ring-1 ring-orange-300'
                            : 'hover:bg-slate-50'
                        } ${isDimmed ? 'opacity-40 hover:opacity-80' : 'opacity-100'}`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`truncate ${
                              isSelected ? 'font-bold text-orange-700' : 'font-medium text-slate-800'
                            }`}
                          >
                            {product.name}
                          </span>
                          <span className="font-mono tabular-nums font-semibold shrink-0">
                            {marginPct !== null ? (
                              <span
                                className={
                                  marginPct >= 50
                                    ? 'text-emerald-700'
                                    : marginPct >= 25
                                      ? 'text-orange-600'
                                      : 'text-red-600'
                                }
                              >
                                {marginPct.toFixed(1).replace('.', ',')}%
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal">
                                {costInfo ? 'Sem preço venda' : 'Sem receita'}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Power BI Drill-Down Panel: Ingredient Cost Composition for Selected Product */}
          {selectedProductRow && (
            <div className="bg-white border border-orange-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    Composição de Custo · {selectedProductRow.product.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedProductRow.recipe
                      ? `Rendimento de ${selectedProductRow.recipe.yieldQuantity.toLocaleString('pt-BR')} un · Peso de cada ingrediente no custo da receita`
                      : 'Este produto ainda não possui receita vinculada'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProductId(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 self-start sm:self-auto cursor-pointer"
                >
                  <XMarkIcon className="h-4 w-4" />
                  Fechar detalhe
                </button>
              </div>

              {selectedProductRow.costInfo && selectedProductRow.costInfo.items.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[...selectedProductRow.costInfo.items]
                    .sort((a, b) => b.cost - a.cost)
                    .map((item) => {
                      const share =
                        selectedProductRow.costInfo!.totalBatchCost > 0
                          ? (item.cost / selectedProductRow.costInfo!.totalBatchCost) * 100
                          : 0;
                      return (
                        <div key={item.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 truncate">
                              <span className="font-semibold text-slate-900">{item.name}</span>
                              <span className="text-slate-400 font-mono ml-1.5">
                                {item.quantity.toLocaleString('pt-BR')} {item.unit}
                              </span>
                            </div>
                            <div className="font-mono tabular-nums shrink-0 flex items-center gap-2">
                              <span className="text-slate-500">
                                {share.toFixed(1).replace('.', ',')}%
                              </span>
                              <span className="font-semibold text-slate-900">
                                {formatCurrencyBRL(item.cost)}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-orange-600 rounded-full"
                              style={{ width: `${Math.max(3, share)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Cadastre uma receita na aba Receitas para visualizar o peso de cada ingrediente no custo.
                </p>
              )}
            </div>
          )}

          {/* Product Cost Table (clickable rows synced with charts) */}
          <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <TagIcon className="h-4 w-4 text-orange-600" />
                <div>
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    Detalhamento de Custo dos Produtos
                  </h3>
                  <p className="text-xs text-slate-500">
                    Clique em qualquer linha para destacar nos gráficos e inspecionar os ingredientes
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Produto</th>
                    <th className="py-3 px-4 text-right">Custo Receita</th>
                    <th className="py-3 px-4 text-right">Custo Unitário</th>
                    <th className="py-3 px-4 text-right">Custo / kg</th>
                    <th className="py-3 px-4 text-right">
                      {selectedClient ? 'Preço Cliente' : 'Venda Média'}
                    </th>
                    <th className="py-3 px-4 text-right">Margem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProductRows.map(
                    ({ product, recipe, costInfo, costPerKg, avgSalePrice, marginPct }) => {
                      const isSelected = selectedProductId === product.id;
                      const isDimmed = selectedProductId !== null && !isSelected;

                      return (
                        <tr
                          key={product.id}
                          onClick={() =>
                            setSelectedProductId((prev) =>
                              prev === product.id ? null : product.id
                            )
                          }
                          className={`cursor-pointer transition-all ${
                            isSelected ? 'bg-orange-50/70' : 'hover:bg-slate-50/70'
                          } ${isDimmed ? 'opacity-45 hover:opacity-85' : 'opacity-100'}`}
                        >
                          <td className="py-3.5 px-4">
                            <div
                              className={`font-semibold ${
                                isSelected ? 'text-orange-700' : 'text-slate-900'
                              }`}
                            >
                              {product.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {recipe
                                ? `Receita rende ${recipe.yieldQuantity.toLocaleString('pt-BR')} un`
                                : 'Sem receita cadastrada'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {costInfo ? formatCurrencyBRL(costInfo.totalBatchCost) : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-bold text-slate-900 whitespace-nowrap">
                            {costInfo ? `${formatSmartUnitCost(costInfo.unitCost)} / un` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {costPerKg !== null ? `${formatCurrencyBRL(costPerKg)} / kg` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {avgSalePrice !== null ? `${formatCurrencyBRL(avgSalePrice)} / un` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs font-semibold whitespace-nowrap">
                            {marginPct !== null ? (
                              <span
                                className={
                                  marginPct >= 50
                                    ? 'text-emerald-700'
                                    : marginPct >= 25
                                      ? 'text-orange-600'
                                      : 'text-red-600'
                                }
                              >
                                {marginPct.toFixed(1).replace('.', ',')}%
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )}
                  {filteredProductRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                        Nenhum produto encontrado para este filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
      </>
    </div>
  );
};

export default CostAnalysisReport;
