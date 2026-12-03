import React, { useState, useMemo } from 'react';
import { Company, Product, SystemSettings } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  DocumentTextIcon,
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from './Icons';
import { buildNFeItems, generateNFeXML } from '../services/nfeService';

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
  const [additionalInfo, setAdditionalInfo] = useState<string>('');
  const [generatedXml, setGeneratedXml] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId);

  const matchingOrders = useMemo(() => {
    if (!selectedCompany) return [];
    return selectedCompany.orders.filter((o) => {
      const d = o.date.split('T')[0];
      return d >= startDate && d <= endDate && o.status === 'confirmed';
    });
  }, [selectedCompany, startDate, endDate]);

  const consolidatedItems = useMemo(() => {
    if (!selectedCompany || matchingOrders.length === 0) return [];
    return buildNFeItems(selectedCompany, matchingOrders, products);
  }, [selectedCompany, matchingOrders, products]);

  const totalNFeValue = useMemo(
    () => consolidatedItems.reduce((sum, item) => sum + item.total, 0),
    [consolidatedItems]
  );

  const handleGenerate = () => {
    if (!selectedCompany) return;
    setErrorMessage(null);

    if (matchingOrders.length === 0) {
      setErrorMessage('Nenhum pedido confirmado encontrado para este cliente no período.');
      return;
    }

    const nextNF = settings.nextNF || 1;
    const serie = 1;

    const xml = generateNFeXML(
      settings,
      selectedCompany,
      matchingOrders,
      products,
      nextNF,
      serie,
      { additionalInfo }
    );
    setGeneratedXml(xml);

    onUpdateSettings({ ...settings, nextNF: nextNF + 1 });

    setSuccessMessage(`XML da NF-e #${nextNF} gerado com sucesso.`);
    setTimeout(() => setSuccessMessage(null), 5000);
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

        <div>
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
                  Cobrança em UN ou KG aplicada automaticamente pela Tabela de Preços do cliente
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

          <Button onClick={handleGenerate} disabled={!selectedCompanyId}>
            <DocumentTextIcon className="h-4 w-4" />
            Gerar XML da NF-e
          </Button>
        </div>
      </Card>

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
          <ExclamationCircleIcon className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-lg text-xs font-medium flex items-center gap-2">
          <CheckCircleIcon className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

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
    </div>
  );
};

export default NotaFiscal;
