import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  ArrowDownTrayIcon,
  CalendarDaysIcon,
  DocumentTextIcon,
  BuildingStorefrontIcon,
  SunIcon,
  MoonIcon,
  XMarkIcon,
} from './Icons';
import {
  buildMonthlyClosingData,
  downloadMonthlyClosingPdf,
  downloadBatchMonthlyClosingPdf,
  formatBRL,
  formatBRLZeroDash,
  formatKilos,
  MonthlyClosingPeriod,
} from '../src/services/monthlyClosingPdf';

interface MonthlyClosingReportProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  initialCompanyId?: string | null;
}

const getCurrentMonthStr = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const formatMonthLabel = (monthStr: string): string => {
  const [y, m] = monthStr.split('-');
  if (!y || !m) return monthStr;
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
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
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isPreviewModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPreviewModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewModalOpen]);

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
    });
  }, [selectedCompany, products, selectedMonth, selectedPeriod, includePending, dueText]);

  const activeDaysCount = useMemo(() => {
    if (!reportData) return 0;
    return reportData.days.filter((day) =>
      Object.values(day.quantities).some((qty) => qty > 0)
    ).length;
  }, [reportData]);

  const handleOpenPreviewModal = () => {
    if (!reportData || reportData.columns.length === 0) {
      setErrorMessage(
        'Sem produtos contratados ou pedidos confirmados para este cliente no mês selecionado.'
      );
      return;
    }
    setIsPreviewModalOpen(true);
  };

  const handleConfirmDownloadSingle = () => {
    if (!reportData) return;
    downloadMonthlyClosingPdf(reportData, settings);
    setIsPreviewModalOpen(false);
    setSuccessMessage(`PDF de fechamento de ${reportData.company.name} baixado com sucesso.`);
  };

  const handleDownloadAllClients = () => {
    const reports = sortedCompanies
      .map((company) =>
        buildMonthlyClosingData(company, products, selectedMonth, {
          includePending,
          dueText,
          period: selectedPeriod,
        })
      )
      .filter((r) => r.columns.length > 0);

    if (reports.length === 0) {
      setErrorMessage('Nenhum cliente possui pedidos ou produtos ativos no mês selecionado.');
      return;
    }
    downloadBatchMonthlyClosingPdf(reports, settings, selectedMonth, selectedPeriod);
    setSuccessMessage(`PDF consolidado com ${reports.length} cliente(s) baixado com sucesso.`);
  };

  const issuerTitle =
    settings.companyName && settings.companyName !== 'Engenho do Pão'
      ? settings.companyName.toUpperCase()
      : 'PADARIA ENGENHO DO PÃO LTDA';

  const periodLabel =
    selectedPeriod === 'morning'
      ? 'Manhã'
      : selectedPeriod === 'afternoon'
        ? 'Tarde'
        : 'Todos os turnos';

  return (
    <div className="space-y-5 animate-fade-in">
      <SaveSuccessPopup
        title="PDF gerado com sucesso!"
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      <SaveSuccessPopup
        variant="error"
        title="Não foi possível gerar o PDF"
        message={errorMessage}
        onClose={() => setErrorMessage(null)}
      />

      {/* Controls Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-5">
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

          <div className="lg:col-span-4">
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

          <div className="lg:col-span-3">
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

        <nav
          aria-label="Filtrar turno do fechamento"
          className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto overflow-y-hidden pt-1"
        >
          <button
            type="button"
            onClick={() => setSelectedPeriod('all')}
            className={`pb-2.5 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              selectedPeriod === 'all'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            Todos os turnos
          </button>
          <button
            type="button"
            onClick={() => setSelectedPeriod('morning')}
            className={`inline-flex items-center gap-1.5 pb-2.5 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              selectedPeriod === 'morning'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <SunIcon className="h-4 w-4 shrink-0" />
            <span>Manhã</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedPeriod('afternoon')}
            className={`inline-flex items-center gap-1.5 pb-2.5 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              selectedPeriod === 'afternoon'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <MoonIcon className="h-4 w-4 shrink-0" />
            <span>Tarde</span>
          </button>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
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

            <Button onClick={handleOpenPreviewModal} disabled={!selectedCompany}>
              <ArrowDownTrayIcon className="h-4 w-4" />
              Baixar PDF do Cliente
            </Button>
          </div>
        </div>
      </Card>

      {/* Lightweight Summary (without spreadsheet preview) */}
      {!selectedCompany ? (
        <div className="text-center py-14 bg-white rounded-xl border border-dashed border-slate-200">
          <BuildingStorefrontIcon className="h-9 w-9 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Nenhum cliente selecionado</h3>
          <p className="text-xs text-slate-500 mt-1">
            Cadastre um cliente para gerar o relatório de fechamento mensal em PDF.
          </p>
        </div>
      ) : reportData && reportData.columns.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-200">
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
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500 capitalize">
                  {formatMonthLabel(selectedMonth)} · {periodLabel}
                </p>
                <h3 className="text-base font-display font-semibold text-slate-900">
                  {reportData.company.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {reportData.columns.length}{' '}
                  {reportData.columns.length === 1 ? 'produto' : 'produtos'} · {activeDaysCount}{' '}
                  {activeDaysCount === 1 ? 'dia com pedido' : 'dias com pedidos'} · Valores conforme
                  a Tabela de Preços do cadastro.
                </p>
              </div>
              <div className="sm:text-right shrink-0">
                <p className="text-xs text-slate-500">Total do Fechamento</p>
                <p className="text-xl font-display font-bold font-mono tabular-nums text-slate-900">
                  {formatBRL(reportData.grandTotal)}
                </p>
              </div>
            </div>
          </Card>
        )
      )}

      {/* Spreadsheet Preview Modal (only shown when clicking "Baixar PDF do Cliente") */}
      {isPreviewModalOpen &&
        reportData &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in no-print"
            role="dialog"
            aria-modal="true"
            onClick={() => setIsPreviewModalOpen(false)}
          >
            <div
              className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-display font-semibold text-slate-900 truncate">
                    Pré-visualização do Fechamento — {reportData.company.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 capitalize">
                    {formatMonthLabel(selectedMonth)} · {periodLabel} · Modelo idêntico ao PDF
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                  aria-label="Fechar pré-visualização"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body: Spreadsheet Preview */}
              <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-50/70">
                <div className="min-w-[680px] max-w-[820px] mx-auto bg-white border border-slate-300 shadow-xs p-3">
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

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  Total Geral: {formatBRL(reportData.grandTotal)}
                </p>
                <div className="flex items-center gap-2.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsPreviewModalOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="button" onClick={handleConfirmDownloadSingle}>
                    <ArrowDownTrayIcon className="h-4 w-4" />
                    Confirmar e Baixar PDF
                  </Button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default MonthlyClosingReport;
