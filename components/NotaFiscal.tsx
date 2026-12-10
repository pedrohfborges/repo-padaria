import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  DocumentTextIcon,
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  CheckCircleIcon,
  XMarkIcon,
} from './Icons';
import { buildNFeItems, generateNFeXML } from '../services/nfeService';
import { getProductGramsPerUnit } from '../src/lib/pricing';
import { validateCNPJ } from '../src/lib/validations';

interface NotaFiscalProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  onUpdateSettings: (settings: SystemSettings) => void;
}

const getTodayLocal = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const NotaFiscal: React.FC<NotaFiscalProps> = ({
  companies,
  products,
  settings,
  onUpdateSettings,
}) => {
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(() => getTodayLocal());
  const [endDate, setEndDate] = useState<string>(() => getTodayLocal());
  const [cfop, setCfop] = useState<string>('5102');
  const [additionalInfo, setAdditionalInfo] = useState<string>('');
  const [generatedXml, setGeneratedXml] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const normalizedCfop = cfop.replace(/\D/g, '').slice(0, 4);

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  const matchingOrders = useMemo(() => {
    if (!selectedCompany) return [];
    return selectedCompany.orders
      .filter((o) => {
        if (o.isBalancePaymentOnly) return false;
        const d = o.date.split('T')[0];
        return d >= startDate && d <= endDate && o.status === 'confirmed';
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [selectedCompany, startDate, endDate]);

  const consolidatedItems = useMemo(() => {
    if (!selectedCompany || matchingOrders.length === 0) return [];
    return buildNFeItems(selectedCompany, matchingOrders, products, {
      cfop: normalizedCfop || '5102',
    });
  }, [selectedCompany, matchingOrders, products, normalizedCfop]);

  const totalNFeValue = useMemo(
    () => consolidatedItems.reduce((sum, item) => sum + item.total, 0),
    [consolidatedItems]
  );

  const totalNFeUnits = useMemo(
    () => consolidatedItems.reduce((sum, item) => sum + item.totalUnits, 0),
    [consolidatedItems]
  );

  const totalNFeKg = useMemo(
    () => consolidatedItems.reduce((sum, item) => sum + item.totalKg, 0),
    [consolidatedItems]
  );

  const formatDateBR = (dateStr: string) => {
    const [y, m, d] = dateStr.split('T')[0].split('-');
    return `${d}/${m}/${y}`;
  };

  const handleOpenConfirmModal = () => {
    if (!selectedCompany) return;
    setErrorMessage(null);

    if (!validateCNPJ(settings.cnpj || '')) {
      setErrorMessage(
        'CNPJ da empresa emitente inválido ou não configurado. Atualize em Configurações do Sistema.'
      );
      return;
    }

    if (!(settings.ie || '').replace(/\D/g, '')) {
      setErrorMessage(
        'Inscrição Estadual (IE) da empresa emitente é obrigatória para emitir NF-e. Preencha em Configurações do Sistema.'
      );
      return;
    }

    if (!/^\d{4}$/.test(normalizedCfop)) {
      setErrorMessage('Informe um CFOP válido com 4 dígitos para emitir a NF-e.');
      return;
    }

    if (matchingOrders.length === 0) {
      setErrorMessage('Nenhum pedido confirmado encontrado para este cliente no período.');
      return;
    }

    setIsConfirmModalOpen(true);
  };

  const handleConfirmGenerate = () => {
    if (!selectedCompany || matchingOrders.length === 0) return;
    setErrorMessage(null);

    const nextNF = settings.nextNF || 1;
    const serie = 1;

    const xml = generateNFeXML(
      settings,
      selectedCompany,
      matchingOrders,
      products,
      nextNF,
      serie,
      { additionalInfo, cfop: normalizedCfop }
    );
    setGeneratedXml(xml);
    setIsConfirmModalOpen(false);

    onUpdateSettings({ ...settings, nextNF: nextNF + 1 });

    setSuccessMessage(`XML da NF-e #${nextNF} gerado e pronto para download.`);
  };

  const handleDownload = () => {
    if (!generatedXml) return;
    const blob = new Blob([generatedXml], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NFe_${selectedCompany?.name.replace(/\s+/g, '_')}_${new Date().getTime()}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const nfCompanies = companies.filter((c) => c.emiteNF);

  return (
    <div className="space-y-6 animate-fade-in">
      <Card className="p-6 space-y-6">
        <div className="pb-4 border-b border-slate-100">
          <h3 className="text-base font-display font-semibold text-slate-900">
            Gerador de Nota Fiscal Eletrônica (XML)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Selecione o cliente habilitado e o período para consolidar pedidos confirmados conforme os parâmetros cadastrados (Unidade ou KG).
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Cliente (Emite NF-e)
            </label>
            <select
              value={selectedCompanyId}
              onChange={(e) => {
                setSelectedCompanyId(e.target.value);
                setGeneratedXml(null);
                setErrorMessage(null);
              }}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 cursor-pointer"
            >
              <option value="">Selecione um cliente...</option>
              {nfCompanies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Data Inicial
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Data Final
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              CFOP da NF-e
            </label>
            <input
              type="text"
              inputMode="numeric"
              list="nf-cfop-presets"
              maxLength={4}
              value={cfop}
              onChange={(e) => {
                setCfop(e.target.value.replace(/\D/g, '').slice(0, 4));
                setGeneratedXml(null);
              }}
              placeholder="5102"
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono font-semibold text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
            <datalist id="nf-cfop-presets">
              <option value="5101">5101 — Venda de produção do estabelecimento</option>
              <option value="5102">5102 — Venda de mercadoria adquirida ou recebida</option>
              <option value="5405">5405 — Venda de mercadoria com substituição tributária</option>
              <option value="5910">5910 — Remessa em bonificação, doação ou brinde</option>
              <option value="6101">6101 — Venda de produção (interestadual)</option>
              <option value="6102">6102 — Venda de mercadoria (interestadual)</option>
            </datalist>
            <p className="text-[11px] text-slate-500 mt-1">
              Definido por nota fiscal (ex: 5101, 5102, 5405).
            </p>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Informações Complementares (opcional)
            </label>
            <input
              type="text"
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              placeholder="Ex: Setorial 1 - 2a quinz."
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
          </div>
        </div>

        {/* Numeração */}
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200/80 space-y-4">
          <div className="flex items-center gap-2.5">
            <DocumentTextIcon className="h-5 w-5 text-orange-600" />
            <div>
              <h4 className="text-sm font-display font-semibold text-slate-900">
                Controle de Numeração
              </h4>
              <p className="text-xs text-slate-500">
                Conferência sequencial antes da geração do arquivo XML
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Número da Próxima Nota
            </label>
            <input
              type="number"
              min={1}
              value={settings.nextNF || 1}
              onChange={(e) =>
                onUpdateSettings({ ...settings, nextNF: parseInt(e.target.value) || 1 })
              }
              className="w-full max-w-xs px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums font-semibold text-slate-900 outline-none focus:border-orange-500"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              O sistema incrementa automaticamente a cada emissão (Série fixa: 1).
            </p>
          </div>
        </div>

        {/* Preview of Consolidated Items before XML Generation */}
        {consolidatedItems.length > 0 && (
          <div className="border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-slate-800 block">
                  Itens Consolidados para a NF-e
                </span>
                <span className="text-[11px] text-slate-500">
                  CFOP{' '}
                  <strong className="font-mono text-slate-700">
                    {normalizedCfop || '----'}
                  </strong>{' '}
                  · Cobrança em UN ou KG aplicada automaticamente pela Tabela de Preços do cliente
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-slate-900">
                Total NF-e:{' '}
                {totalNFeValue.toLocaleString('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                })}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-white text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-4">Produto</th>
                    <th className="py-2.5 px-3 text-right">Unid. Pedidos</th>
                    <th className="py-2.5 px-3 text-right">Peso Total</th>
                    <th className="py-2.5 px-3 text-center">Padrão NF-e</th>
                    <th className="py-2.5 px-3 text-right">Qtd. XML</th>
                    <th className="py-2.5 px-3 text-right">Valor Unit.</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {consolidatedItems.map((item) => (
                    <tr key={item.productName} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {item.productName}
                        <span className="ml-1.5 text-[11px] font-mono text-slate-400">
                          ({item.gramsPerUnit}g)
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.totalUnits}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.totalKg.toLocaleString('pt-BR', {
                          minimumFractionDigits: 3,
                          maximumFractionDigits: 3,
                        })}{' '}
                        kg
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700">
                        {item.uCom}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {item.qCom.toFixed(4)} {item.uCom}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.vUnCom.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 4,
                        })}
                        /{item.uCom.toLowerCase()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {item.total.toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <div className="text-xs text-slate-500">
            {selectedCompanyId ? (
              <span>
                Pedidos confirmados no período:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {matchingOrders.length}
                </strong>
              </span>
            ) : nfCompanies.length === 0 ? (
              <span>Nenhum cliente está marcado com "Emite NF" no cadastro.</span>
            ) : (
              <span>Selecione um cliente para consultar pedidos disponíveis.</span>
            )}
          </div>

          <Button onClick={handleOpenConfirmModal} disabled={!selectedCompanyId}>
            <DocumentTextIcon className="h-4 w-4" />
            Gerar XML da NF-e
          </Button>
        </div>
      </Card>

      <SaveSuccessPopup
        variant="error"
        title="Não foi possível emitir a NF-e"
        message={errorMessage}
        onClose={() => setErrorMessage(null)}
      />

      <SaveSuccessPopup
        title="NF-e gerada com sucesso!"
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      {generatedXml && (
        <Card className="p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h4 className="text-sm font-display font-semibold text-slate-900">
              Pré-visualização do XML Gerado
            </h4>
            <Button variant="secondary" onClick={handleDownload}>
              <ArrowDownTrayIcon className="h-4 w-4" />
              Baixar Arquivo XML
            </Button>
          </div>
          <div className="bg-slate-950 p-4 rounded-xl max-h-80 overflow-y-auto">
            <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-all">
              {generatedXml}
            </pre>
          </div>
        </Card>
      )}

      {selectedCompanyId && !generatedXml && (
        <div className="p-10 text-center bg-white rounded-xl border border-dashed border-slate-200">
          <MagnifyingGlassIcon className="h-8 w-8 mx-auto mb-2 text-slate-300" />
          <h4 className="text-sm font-semibold text-slate-900">Pronto para gerar</h4>
          <p className="text-xs text-slate-500 mt-1">
            <span className="font-mono tabular-nums font-medium text-slate-700">
              {matchingOrders.length}
            </span>{' '}
            pedido(s) confirmado(s) encontrado(s) para {selectedCompany?.name}.
          </p>
        </div>
      )}

      {isConfirmModalOpen &&
        selectedCompany &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setIsConfirmModalOpen(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                    <DocumentTextIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-display font-bold text-slate-900 truncate">
                      Conferência de Emissão — NF-e nº {settings.nextNF || 1}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">
                      Série 1 · CFOP <span className="font-mono font-semibold text-slate-700">{normalizedCfop}</span> · {selectedCompany.name} ·{' '}
                      <span className="font-mono">
                        {selectedCompany.type === 'PJ'
                          ? selectedCompany.cnpj
                          : selectedCompany.cpf}
                      </span>{' '}
                      · {formatDateBR(startDate)} a {formatDateBR(endDate)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-6 flex-1">
                <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-200 bg-slate-50/50">
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Pedidos no Período</p>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {matchingOrders.length}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Unidades Somadas</p>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {totalNFeUnits} un
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Peso Total Estimado</p>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {totalNFeKg.toLocaleString('pt-BR', {
                        minimumFractionDigits: 3,
                        maximumFractionDigits: 3,
                      })}{' '}
                      kg
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Valor Total da NF-e</p>
                    <p className="text-lg font-bold text-orange-600 font-mono tabular-nums mt-0.5">
                      {totalNFeValue.toLocaleString('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      })}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
                    <h4 className="text-sm font-display font-bold text-slate-900">
                      Planilha Consolidada da Nota (Itens do XML)
                    </h4>
                    <span className="text-xs text-slate-500">
                      Valores, modelo de cobrança e unidade fiscal (UN ou KG) conforme Tabela de Preços
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3 text-center">#</th>
                          <th className="py-2.5 px-3">Produto</th>
                          <th className="py-2.5 px-3">NCM</th>
                          <th className="py-2.5 px-3">CFOP</th>
                          <th className="py-2.5 px-3 text-right">Unid. Pedidas</th>
                          <th className="py-2.5 px-3 text-right">Peso Total</th>
                          <th className="py-2.5 px-3 text-center">Modelo de Cobrança</th>
                          <th className="py-2.5 px-3 text-center">Unid. NF-e</th>
                          <th className="py-2.5 px-3 text-right">Qtd. XML</th>
                          <th className="py-2.5 px-3 text-right">Valor Unit.</th>
                          <th className="py-2.5 px-3 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {consolidatedItems.map((item, idx) => (
                          <tr key={item.productName} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {item.productName}{' '}
                              <span className="text-slate-400 font-mono">
                                ({item.gramsPerUnit}g)
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {item.ncm}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {item.cfop}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {item.totalUnits}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {item.totalKg.toLocaleString('pt-BR', {
                                minimumFractionDigits: 3,
                                maximumFractionDigits: 3,
                              })}{' '}
                              kg
                            </td>
                            <td className="py-2.5 px-3 text-center font-medium text-slate-700">
                              {item.uCom === 'KG' ? 'Por Peso (KG)' : 'Por Unidade'}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">
                              {item.uCom}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {item.qCom.toFixed(4)} {item.uCom}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {item.vUnCom.toLocaleString('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 4,
                              })}
                              /{item.uCom.toLowerCase()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                              {item.total.toLocaleString('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                          <td colSpan={4} className="py-3 px-3">
                            TOTAL GERAL DA NF-e
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {totalNFeUnits}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {totalNFeKg.toLocaleString('pt-BR', {
                              minimumFractionDigits: 3,
                              maximumFractionDigits: 3,
                            })}{' '}
                            kg
                          </td>
                          <td
                            colSpan={4}
                            className="py-3 px-3 text-right text-slate-500 font-medium"
                          >
                            Valor dos Produtos / Nota
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-orange-600 text-sm">
                            {totalNFeValue.toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            })}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
                    <h4 className="text-sm font-display font-bold text-slate-900">
                      Detalhamento dos Pedidos no Período ({matchingOrders.length})
                    </h4>
                    <span className="text-xs text-slate-500">
                      Relação diária de pedidos confirmados incluídos nesta nota
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">Data</th>
                          <th className="py-2.5 px-3">Turno</th>
                          <th className="py-2.5 px-3">Itens do Pedido</th>
                          <th className="py-2.5 px-3 text-right">Peso</th>
                          <th className="py-2.5 px-3 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {matchingOrders.map((order) => {
                          const orderKg = order.items.reduce((sum, it) => {
                            const prod = products.find((p) => p.name === it.productName);
                            const grams =
                              it.gramsPerUnit || getProductGramsPerUnit(prod);
                            return sum + (it.quantity * grams) / 1000;
                          }, 0);
                          const orderVal = order.items.reduce(
                            (sum, it) => sum + it.quantity * (it.price || 0),
                            0
                          );
                          return (
                            <tr key={order.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 font-mono text-slate-700">
                                {formatDateBR(order.date)}
                              </td>
                              <td className="py-2 px-3 text-slate-700">
                                {order.period === 'afternoon' ? 'Tarde' : 'Manhã'}
                              </td>
                              <td className="py-2 px-3 text-slate-800">
                                {order.items
                                  .map((it) => `${it.productName}: ${it.quantity} un`)
                                  .join(' · ')}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                                {orderKg.toLocaleString('pt-BR', {
                                  minimumFractionDigits: 3,
                                  maximumFractionDigits: 3,
                                })}{' '}
                                kg
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {orderVal.toLocaleString('pt-BR', {
                                  style: 'currency',
                                  currency: 'BRL',
                                })}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <p className="text-xs text-slate-500">
                  <strong>Emitente:</strong> {settings.companyName} ·{' '}
                  <span className="font-mono">{settings.cnpj}</span> · IE:{' '}
                  <span className="font-mono">{settings.ie || 'Não informada'}</span>
                </p>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <p className="text-xs text-slate-500">
                  Ao confirmar, o XML da NF-e #{settings.nextNF || 1} será gerado e a próxima numeração avançará para #{(settings.nextNF || 1) + 1}.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsConfirmModalOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="button" onClick={handleConfirmGenerate}>
                    <CheckCircleIcon className="h-4 w-4" />
                    Confirmar e Gerar XML da NF-e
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

export default NotaFiscal;
