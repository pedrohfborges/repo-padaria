import React, { useState, useEffect, useMemo } from 'react';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  buildMonthlyClosingData,
  downloadBatchMonthlyClosingPdf,
  downloadMonthlyClosingPdf,
  formatBRL,
  formatKilos,
  MonthlyClosingPeriod,
  PricingBasis,
} from '../src/services/monthlyClosingPdf';
import { ArrowDownTrayIcon, ArrowPathIcon } from './Icons';

const OVERRIDES_STORAGE_KEY = 'monthly_closing_overrides_v1';

type CompanyProductOverride = {
  gramsPerUnit?: number;
  price?: number;
  pricingBasis?: PricingBasis;
};

type OverridesMap = Record<string, Record<string, CompanyProductOverride>>;

interface MonthlyClosingReportProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  initialCompanyId?: string;
}

const getDefaultMonthStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const MonthlyClosingReport: React.FC<MonthlyClosingReportProps> = ({
  companies,
  products,
  settings,
  initialCompanyId,
}) => {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    initialCompanyId || companies[0]?.id || ''
  );
  const [monthStr, setMonthStr] = useState<string>(getDefaultMonthStr());
  const [period, setPeriod] = useState<MonthlyClosingPeriod>('all');
  const [includePending, setIncludePending] = useState<boolean>(false);
  const [dueText, setDueText] = useState<string>('C/APRES.');
  const [overrides, setOverrides] = useState<OverridesMap>(() => {
    try {
      const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (initialCompanyId) {
      setSelectedCompanyId(initialCompanyId);
    }
  }, [initialCompanyId]);

  useEffect(() => {
    if (!selectedCompanyId && companies.length > 0) {
      setSelectedCompanyId(companies[0].id);
    }
  }, [companies, selectedCompanyId]);

  const persistOverrides = (next: OverridesMap) => {
    setOverrides(next);
    try {
      localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const selectedCompany =
    companies.find((c) => c.id === selectedCompanyId) || companies[0];

  const closingData = useMemo(() => {
    if (!selectedCompany) return null;
    return buildMonthlyClosingData(selectedCompany, products, monthStr, {
      includePending,
      dueText,
      period,
      overrides: overrides[selectedCompany.id],
    });
  }, [selectedCompany, products, monthStr, includePending, dueText, period, overrides]);

  const updateProductOverride = (
    productName: string,
    patch: Partial<CompanyProductOverride>
  ) => {
    if (!selectedCompany) return;
    const companyOverrides = overrides[selectedCompany.id] || {};
    const current = companyOverrides[productName] || {};
    persistOverrides({
      ...overrides,
      [selectedCompany.id]: {
        ...companyOverrides,
        [productName]: { ...current, ...patch },
      },
    });
  };

  const handleResetOverrides = () => {
    if (!selectedCompany) return;
    const next = { ...overrides };
    delete next[selectedCompany.id];
    persistOverrides(next);
  };

  const handleExportAll = () => {
    const reports = companies
      .map((c) =>
        buildMonthlyClosingData(c, products, monthStr, {
          includePending,
          dueText,
          period,
          overrides: overrides[c.id],
        })
      )
      .filter((rep) => rep.columns.length > 0);

    if (reports.length === 0) return;
    downloadBatchMonthlyClosingPdf(reports, settings, monthStr, period);
  };

  if (!selectedCompany || !closingData) {
    return (
      <Card className="p-10 text-center text-sm text-slate-500">
        Cadastre ao menos um cliente para gerar o fechamento mensal.
      </Card>
    );
  }

  const hasCompanyOverrides = Boolean(
    overrides[selectedCompany.id] &&
      Object.keys(overrides[selectedCompany.id]).length > 0
  );

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Cliente
              </label>
              <select
                value={selectedCompany.id}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 cursor-pointer"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Mês de Referência
              </label>
              <input
                type="month"
                value={monthStr}
                onChange={(e) => setMonthStr(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Turno
              </label>
              <select
                value={period}
                onChange={(e) =>
                  setPeriod(e.target.value as MonthlyClosingPeriod)
                }
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 cursor-pointer"
              >
                <option value="all">Todos os Turnos</option>
                <option value="morning">Manhã</option>
                <option value="afternoon">Tarde</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Vencimento (PDF)
              </label>
              <input
                type="text"
                value={dueText}
                onChange={(e) => setDueText(e.target.value)}
                placeholder="C/APRES."
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="secondary" onClick={handleExportAll}>
              <ArrowDownTrayIcon className="h-4 w-4" />
              Exportar Todos (PDF)
            </Button>
            <Button
              onClick={() => downloadMonthlyClosingPdf(closingData, settings)}
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              Baixar PDF do Cliente
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
            />
            Incluir pedidos pendentes (além dos confirmados)
          </label>

          {hasCompanyOverrides && (
            <button
              type="button"
              onClick={handleResetOverrides}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 hover:underline cursor-pointer"
            >
              <ArrowPathIcon className="h-3.5 w-3.5" />
              Restaurar valores do cadastro
            </button>
          )}
        </div>
      </Card>

      {closingData.columns.length > 0 && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Parâmetros de Cálculo do Fechamento
              </h3>
              <p className="text-xs text-slate-500">
                Ajuste gramatura, cobrança (Kg/Unid) ou preço unitário caso precise simular ou corrigir o fechamento.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Total Geral</span>
              <span className="text-lg font-bold font-mono tabular-nums text-orange-600">
                {formatBRL(closingData.grandTotal)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {closingData.columns.map((col) => (
              <div
                key={col.productName}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {col.productName}
                  </p>
                  <span className="text-xs font-mono font-semibold text-slate-700">
                    {formatBRL(col.subtotal)}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Base
                    </label>
                    <select
                      value={col.pricingBasis}
                      onChange={(e) =>
                        updateProductOverride(col.productName, {
                          pricingBasis: e.target.value as PricingBasis,
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs outline-none focus:border-orange-500"
                    >
                      <option value="unit">Unid.</option>
                      <option value="kg">Kg</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Peso (g)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={col.gramsPerUnit}
                      onChange={(e) =>
                        updateProductOverride(col.productName, {
                          gramsPerUnit: Math.max(1, Number(e.target.value) || 50),
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono text-right outline-none focus:border-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Preço (/{col.pricingBasis === 'kg' ? 'kg' : 'un'})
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
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono text-right outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-5 overflow-x-auto">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Pré-visualização da Planilha Mensal — {selectedCompany.name}
          </h3>
          <span className="text-xs text-slate-500 font-mono">
            {monthStr.split('-').reverse().join('/')}
          </span>
        </div>

        {closingData.columns.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            Nenhum produto configurado ou movimentado neste período.
          </p>
        ) : (
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold">
                <th className="border border-slate-300 py-2 px-2.5 text-center">
                  DATAS
                </th>
                {closingData.columns.map((col) => (
                  <th
                    key={col.productName}
                    className="border border-slate-300 py-2 px-2.5 text-center"
                  >
                    {col.productName.toUpperCase()}
                  </th>
                ))}
                <th className="border border-slate-300 py-2 px-2.5 text-center">
                  OBS
                </th>
              </tr>
            </thead>
            <tbody>
              {closingData.days.map((row) => (
                <tr
                  key={row.dateIso}
                  className={
                    row.obs
                      ? 'bg-slate-50 text-slate-600'
                      : 'bg-white text-slate-800'
                  }
                >
                  <td className="border border-slate-300 py-1 px-2 text-center font-mono">
                    {row.dateDisplay}
                  </td>
                  {closingData.columns.map((col) => {
                    const q = row.quantities[col.productName] || 0;
                    return (
                      <td
                        key={col.productName}
                        className="border border-slate-300 py-1 px-2 text-center font-mono tabular-nums"
                      >
                        {q > 0 ? q : ''}
                      </td>
                    );
                  })}
                  <td className="border border-slate-300 py-1 px-2 text-center text-[11px] font-medium">
                    {row.obs}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 font-semibold">
              <tr>
                <td className="border border-slate-300 py-1.5 px-2 text-center">
                  SOMA
                </td>
                {closingData.columns.map((col) => (
                  <td
                    key={col.productName}
                    className="border border-slate-300 py-1.5 px-2 text-center font-mono"
                  >
                    {col.totalUnits}
                  </td>
                ))}
                <td className="border border-slate-300 py-1.5 px-2" />
              </tr>
              <tr>
                <td className="border border-slate-300 py-1.5 px-2 text-center">
                  Peso / Unid
                </td>
                {closingData.columns.map((col) => (
                  <td
                    key={col.productName}
                    className="border border-slate-300 py-1.5 px-2 text-center font-mono"
                  >
                    {col.pricingBasis === 'kg'
                      ? `${formatKilos(col.totalKilos)} kg`
                      : `${col.totalUnits} un`}
                  </td>
                ))}
                <td className="border border-slate-300 py-1.5 px-2" />
              </tr>
              <tr>
                <td className="border border-slate-300 py-1.5 px-2 text-center">
                  PREÇOS
                </td>
                {closingData.columns.map((col) => (
                  <td
                    key={col.productName}
                    className="border border-slate-300 py-1.5 px-2 text-center font-mono"
                  >
                    {formatBRL(col.price)}/{col.pricingBasis === 'kg' ? 'kg' : 'un'}
                  </td>
                ))}
                <td className="border border-slate-300 py-1.5 px-2" />
              </tr>
              <tr className="bg-orange-50/60 text-slate-900">
                <td className="border border-slate-300 py-2 px-2 text-center font-bold">
                  SUBTOTAL
                </td>
                {closingData.columns.map((col) => (
                  <td
                    key={col.productName}
                    className="border border-slate-300 py-2 px-2 text-center font-mono font-bold"
                  >
                    {formatBRL(col.subtotal)}
                  </td>
                ))}
                <td className="border border-slate-300 py-2 px-2 text-center font-mono font-bold text-orange-700">
                  {formatBRL(closingData.grandTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </Card>
    </div>
  );
};

export default MonthlyClosingReport;
