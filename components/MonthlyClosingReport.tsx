import React, { useState, useMemo, useEffect } from 'react';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  ArrowDownTrayIcon,
  CalendarDaysIcon,
  DocumentTextIcon,
  BuildingStorefrontIcon,
  SunIcon,
  MoonIcon,
} from './Icons';
import {
  buildMonthlyClosingData,
  downloadMonthlyClosingPdf,
  downloadBatchMonthlyClosingPdf,
  formatBRL,
  formatBRLZeroDash,
  formatKilos,
  PricingBasis,
  MonthlyClosingPeriod,
} from '../src/services/monthlyClosingPdf';

interface MonthlyClosingReportProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  initialCompanyId?: string | null;
}

type CompanyOverridesMap = Record<
  string,
  Record<
    string,
    {
      gramsPerUnit?: number;
      price?: number;
      pricingBasis?: PricingBasis;
    }
  >
>;

const OVERRIDES_STORAGE_KEY = 'monthly_closing_overrides_v1';

const getCurrentMonthStr = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const MonthlyClosingReport: React.FC<MonthlyClosingReportProps> = ({
  companies,
  products,
  settings,
  initialCompanyId,
}) => {
  const sortedCompanies = useMemo(
    () => [...companies].sort((a, b) => a.name.localeCompare(b.name)),
    [companies]
  );

  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(() => {
    if (initialCompanyId && companies.some((c) => c.id === initialCompanyId)) {
      return initialCompanyId;
    }
    const firstPj = sortedCompanies.find((c) => c.type === 'PJ');
    return firstPj?.id || sortedCompanies[0]?.id || '';
  });

  useEffect(() => {
    if (initialCompanyId && companies.some((c) => c.id === initialCompanyId)) {
      setSelectedCompanyId(initialCompanyId);
    }
  }, [initialCompanyId, companies]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthStr());
  const [selectedPeriod, setSelectedPeriod] = useState<MonthlyClosingPeriod>('all');
  const [dueText, setDueText] = useState<string>('C/APRES.');
  const [includePending, setIncludePending] = useState<boolean>(false);
  const [overridesMap, setOverridesMap] = useState<CompanyOverridesMap>(() => {
    try {
      const saved = localStorage.getItem(OVERRIDES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overridesMap));
    } catch {
      // ignore storage errors
    }
  }, [overridesMap]);

  const selectedCompany = useMemo(
    () => sortedCompanies.find((c) => c.id === selectedCompanyId) || null,
    [sortedCompanies, selectedCompanyId]
  );

  const reportData = useMemo(() => {
    if (!selectedCompany) return null;
    return buildMonthlyClosingData(selectedCompany, products, selectedMonth, {
      includePending,
      dueText,
      period: selectedPeriod,
      overrides: overridesMap[selectedCompany.id],
    });
  }, [selectedCompany, products, selectedMonth, selectedPeriod, includePending, dueText, overridesMap]);

  const updateProductOverride = (
    productName: string,
    patch: { gramsPerUnit?: number; price?: number; pricingBasis?: PricingBasis }
  ) => {
    if (!selectedCompany) return;
    setOverridesMap((prev) => ({
      ...prev,
      [selectedCompany.id]: {
        ...(prev[selectedCompany.id] || {}),
        [productName]: {
          ...(prev[selectedCompany.id]?.[productName] || {}),
          ...patch,
        },
      },
    }));
  };

  const resetCompanyOverrides = () => {
    if (!selectedCompany) return;
    setOverridesMap((prev) => {
      const copy = { ...prev };
      delete copy[selectedCompany.id];
      return copy;
    });
  };

  const handleDownloadSingle = () => {
    if (!reportData) return;
    downloadMonthlyClosingPdf(reportData, settings);
  };

  const handleDownloadAllClients = () => {
    const reports = sortedCompanies
      .map((company) =>
        buildMonthlyClosingData(company, products, selectedMonth, {
          includePending,
          dueText,
          period: selectedPeriod,
          overrides: overridesMap[company.id],
        })
      )
      .filter((r) => r.columns.length > 0);

    if (reports.length === 0) return;
    downloadBatchMonthlyClosingPdf(reports, settings, selectedMonth, selectedPeriod);
  };

  const issuerTitle =
    settings.companyName && settings.companyName !== 'Engenho do Pão'
      ? settings.companyName.toUpperCase()
      : 'PADARIA ENGENHO DO PÃO LTDA';

  const hasCustomOverrides = Boolean(
    selectedCompany &&
      overridesMap[selectedCompany.id] &&
      Object.keys(overridesMap[selectedCompany.id]).length > 0
  );

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Controls Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Cliente
            </label>
            <select
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer"
            >
              {sortedCompanies.length === 0 && <option value="">Nenhum cliente</option>}
              {sortedCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Mês de Fechamento
            </label>
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15">
              <CalendarDaysIcon className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 outline-none cursor-pointer"
              />
            </div>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Turno
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/70">
              <button
                type="button"
                onClick={() => setSelectedPeriod('all')}
                className={`py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedPeriod === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setSelectedPeriod('morning')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedPeriod === 'morning'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SunIcon className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>Manhã</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPeriod('afternoon')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedPeriod === 'afternoon'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MoonIcon className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                <span>Tarde</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Vencimento (rodapé)
            </label>
            <input
              type="text"
              value={dueText}
              onChange={(e) => setDueText(e.target.value)}
              placeholder="C/APRES."
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
            />
            <span>Incluir pedidos pendentes/agendados no mês</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={handleDownloadAllClients}
              disabled={sortedCompanies.length === 0}
              title="Gera um arquivo PDF com uma página para cada cliente ativo no mês"
            >
              <DocumentTextIcon className="h-4 w-4" />
              Todos os Clientes (PDF)
            </Button>

            <Button onClick={handleDownloadSingle} disabled={!reportData}>
              <ArrowDownTrayIcon className="h-4 w-4" />
              Baixar PDF do Cliente
            </Button>
          </div>
        </div>
      </Card>

      {/* Product Parameters Configuration */}
      {reportData && reportData.columns.length > 0 && (
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-semibold text-slate-800">
                Parâmetros das Colunas ({selectedCompany?.name})
              </h4>
              <p className="text-xs text-slate-500">
                Ajuste a gramatura para cálculo dos kilos ou defina se o preço é por Unidade ou por Kg.
              </p>
            </div>
            {hasCustomOverrides && (
              <button
                type="button"
                onClick={resetCompanyOverrides}
                className="text-xs font-medium text-orange-600 hover:text-orange-700 cursor-pointer shrink-0"
              >
                Restaurar padrão
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {reportData.columns.map((col) => (
              <div
                key={col.productName}
                className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-2.5"
              >
                <p className="text-xs font-semibold text-slate-900 truncate" title={col.productName}>
                  {col.productName}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Gramas/un
                    </label>
                    <input
                      type="number"
                      min={1}
                      disabled={col.pricingBasis === 'unit'}
                      value={col.gramsPerUnit}
                      onChange={(e) =>
                        updateProductOverride(col.productName, {
                          gramsPerUnit: Math.max(1, Number(e.target.value) || 50),
                        })
                      }
                      title={
                        col.pricingBasis === 'unit'
                          ? 'Gramatura utilizada apenas quando a cobrança é por Kg'
                          : 'Peso unitário em gramas para cálculo dos kilos'
                      }
                      className={`w-full px-2 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-mono tabular-nums text-slate-900 outline-none focus:border-orange-500 ${
                        col.pricingBasis === 'unit' ? 'opacity-45 bg-slate-100 cursor-not-allowed' : ''
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      {col.pricingBasis === 'kg' ? 'Preço/kg (R$)' : 'Preço/un (R$)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={col.price}
                      onChange={(e) =>
                        updateProductOverride(col.productName, {
                          price: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-mono tabular-nums text-slate-900 outline-none focus:border-orange-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-0.5 rounded-md">
                  <button
                    type="button"
                    onClick={() =>
                      updateProductOverride(col.productName, { pricingBasis: 'unit' })
                    }
                    className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      col.pricingBasis === 'unit'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Por Unid.
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateProductOverride(col.productName, { pricingBasis: 'kg' })
                    }
                    className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      col.pricingBasis === 'kg'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Por Kg
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Live Spreadsheet Preview */}
      {!selectedCompany ? (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-200">
          <BuildingStorefrontIcon className="h-9 w-9 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Nenhum cliente selecionado</h3>
          <p className="text-xs text-slate-500 mt-1">
            Cadastre um cliente para gerar o relatório de fechamento mensal em PDF.
          </p>
        </div>
      ) : (
        <Card className="p-4 sm:p-6 overflow-hidden">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-900">
                Pré-visualização do Fechamento Mensal
              </h3>
              <p className="text-xs text-slate-500">
                Modelo idêntico ao arquivo PDF que será gerado para envio ao cliente
              </p>
            </div>
            {reportData && (
              <span className="text-sm font-mono tabular-nums font-bold text-slate-900">
                Total: {formatBRL(reportData.grandTotal)}
              </span>
            )}
          </div>

          {reportData && reportData.columns.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <DocumentTextIcon className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">
                Sem produtos contratados ou pedidos neste mês
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Configure a Tabela de Preços do cliente ou confirme pedidos no mês selecionado.
              </p>
            </div>
          ) : (
            reportData && (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[680px] max-w-[820px] mx-auto bg-white border border-slate-300 p-3">
                  <table className="w-full border-collapse text-xs text-black font-sans">
                    <tbody>
                      {/* Bakery Header */}
                      <tr>
                        <th
                          colSpan={reportData.columns.length + 2}
                          className="border border-black py-1.5 px-2 text-center font-bold text-sm text-red-600"
                        >
                          {issuerTitle}
                        </th>
                      </tr>

                      {/* Cliente */}
                      <tr>
                        <td className="border border-black py-1 px-2 text-center font-bold w-24">
                          Cliente:
                        </td>
                        <td
                          colSpan={reportData.columns.length}
                          className="border border-black py-1 px-2 text-center font-bold text-sm"
                        >
                          {reportData.company.name.toUpperCase()}
                        </td>
                        <td className="border border-black py-1 px-2 w-24 text-center font-bold text-xs">
                          {reportData.period === 'morning'
                            ? 'MANHÃ'
                            : reportData.period === 'afternoon'
                              ? 'TARDE'
                              : ''}
                        </td>
                      </tr>

                      {/* Spacer */}
                      <tr>
                        <td
                          colSpan={reportData.columns.length + 2}
                          className="border border-black h-4"
                        />
                      </tr>

                      {/* CNPJ / CPF */}
                      <tr>
                        <td className="border border-black py-1 px-2 text-center">
                          {reportData.company.type === 'PF' ? 'CPF:' : 'CNPJ:'}
                        </td>
                        <td
                          colSpan={reportData.columns.length}
                          className="border border-black py-1 px-2 text-center font-mono tabular-nums"
                        >
                          {reportData.company.type === 'PF'
                            ? reportData.company.cpf || '—'
                            : reportData.company.cnpj || '—'}
                        </td>
                        <td className="border border-black py-1 px-2" />
                      </tr>

                      {/* Table Headers */}
                      <tr>
                        <th className="border border-black py-1 px-2 text-center font-normal">
                          DATAS
                        </th>
                        {reportData.columns.map((col) => (
                          <th
                            key={col.productName}
                            className="border border-black py-1 px-2 text-center font-normal"
                          >
                            {col.productName}
                          </th>
                        ))}
                        <th className="border border-black py-1 px-2 text-center font-normal">
                          OBS
                        </th>
                      </tr>

                      {/* Days */}
                      {reportData.days.map((row) => (
                        <tr key={row.dateIso}>
                          <td className="border border-black py-0.5 px-2 text-center font-bold tabular-nums">
                            {row.dateDisplay}
                          </td>
                          {reportData.columns.map((col) => {
                            const qty = row.quantities[col.productName] || 0;
                            return (
                              <td
                                key={col.productName}
                                className="border border-black py-0.5 px-2 text-center tabular-nums"
                              >
                                {qty > 0 ? qty : ''}
                              </td>
                            );
                          })}
                          <td className="border border-black py-0.5 px-2 text-center font-bold">
                            {row.obs}
                          </td>
                        </tr>
                      ))}

                      {/* SOMA */}
                      <tr>
                        <td className="border border-black py-1 px-2 text-center font-bold">
                          SOMA
                        </td>
                        {reportData.columns.map((col) => (
                          <td
                            key={col.productName}
                            className="border border-black py-1 px-2 text-center font-bold tabular-nums"
                          >
                            {col.totalUnits}
                          </td>
                        ))}
                        <td className="border border-black py-1 px-2" />
                      </tr>

                      {/* kilos / unidades */}
                      {(() => {
                        const hasKgCol = reportData.columns.some((c) => c.pricingBasis === 'kg');
                        const hasUnitCol = reportData.columns.some(
                          (c) => c.pricingBasis === 'unit'
                        );
                        const basisRowLabel =
                          hasKgCol && hasUnitCol
                            ? 'unid. / kilos'
                            : hasUnitCol
                              ? 'unidades'
                              : 'kilos';

                        return (
                          <tr>
                            <td className="border border-black py-1 px-2 text-center">
                              {basisRowLabel}
                            </td>
                            {reportData.columns.map((col) => (
                              <td
                                key={col.productName}
                                className="border border-black py-1 px-2 text-center tabular-nums"
                              >
                                {col.pricingBasis === 'kg'
                                  ? hasUnitCol
                                    ? `${formatKilos(col.totalKilos)} kg`
                                    : formatKilos(col.totalKilos)
                                  : `${col.totalUnits} un`}
                              </td>
                            ))}
                            <td className="border border-black py-1 px-2" />
                          </tr>
                        );
                      })()}

                      {/* PREÇOS */}
                      <tr>
                        <td className="border border-black py-1 px-2 text-center font-bold">
                          PREÇOS
                        </td>
                        {reportData.columns.map((col) => (
                          <td
                            key={col.productName}
                            className="border border-black py-1 px-2 text-center font-bold tabular-nums"
                          >
                            {formatBRL(col.price)}/{col.pricingBasis === 'kg' ? 'kg' : 'un'}
                          </td>
                        ))}
                        <td className="border border-black py-1 px-2" />
                      </tr>

                      {/* Subtotals */}
                      <tr>
                        <td className="py-1 px-2" />
                        {reportData.columns.map((col) => (
                          <td
                            key={col.productName}
                            className="border border-black py-1 px-2 text-center font-bold tabular-nums"
                          >
                            {formatBRLZeroDash(col.subtotal)}
                          </td>
                        ))}
                        <td className="border border-black py-1 px-2 text-center font-bold tabular-nums">
                          {formatBRLZeroDash(0)}
                        </td>
                      </tr>

                      {/* Spacer before TOTAL GERAL */}
                      <tr>
                        <td colSpan={reportData.columns.length + 2} className="h-3" />
                      </tr>

                      {/* TOTAL GERAL */}
                      <tr>
                        <td
                          colSpan={reportData.columns.length >= 2 ? 2 : 1}
                          className="border border-black py-1.5 px-2 text-center font-bold"
                        >
                          TOTAL GERAL
                        </td>
                        <td className="border border-black py-1.5 px-2 text-center font-bold tabular-nums">
                          {formatBRL(reportData.grandTotal)}
                        </td>
                        <td
                          colSpan={
                            reportData.columns.length >= 2
                              ? Math.max(1, reportData.columns.length - 1)
                              : 1
                          }
                          className="border border-black py-1.5 px-2 text-center font-bold"
                        >
                          VENC.: {dueText.toUpperCase() || 'C/APRES.'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}
        </Card>
      )}
    </div>
  );
};

export default MonthlyClosingReport;
