import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Company, Order, Product, SystemSettings } from '../types';
import { api } from '../src/services/api';
import {
  buildNFeItems,
  NFeConsolidatedItem,
} from '../services/nfeService';
import { getProductGramsPerUnit } from '../src/lib/pricing';
import { getLocalDateString } from '../src/services/orderService';
import Card from './common/Card';
import Button from './common/Button';
import Input from './common/Input';
import Select from './common/Select';
import {
  DocumentTextIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  XMarkIcon,
} from './Icons';

interface NotaFiscalProps {
  companies: Company[];
  products: Product[];
  settings: SystemSettings;
  onUpdateNextNF: (nextNF: number) => void;
}

interface NFePreviewData {
  client: Company;
  orders: Order[];
  items: NFeConsolidatedItem[];
  nfNumber: number;
  totalAmount: number;
  totalUnits: number;
  totalKg: number;
}

const formatBRL = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatDateBR = (dateStr: string) => {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('T')[0].split('-');
  return `${d}/${m}/${y}`;
};

const NotaFiscal: React.FC<NotaFiscalProps> = ({
  companies,
  products,
  settings,
  onUpdateNextNF,
}) => {
  const nfEligibleCompanies = useMemo(
    () => companies.filter((c) => c.emiteNF),
    [companies]
  );

  const [selectedClientId, setSelectedClientId] = useState<string>(
    nfEligibleCompanies[0]?.id || ''
  );

  const defaultStartDate = useMemo(() => {
    const today = getLocalDateString(0);
    return `${today.slice(0, 8)}01`;
  }, []);

  const [startDate, setStartDate] = useState<string>(defaultStartDate);
  const [endDate, setEndDate] = useState<string>(getLocalDateString(0));
  const [additionalInfo, setAdditionalInfo] = useState<string>('');
  const [nfNumberInput, setNfNumberInput] = useState<number>(
    settings.nextNF ?? 3812
  );
  const [error, setError] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [nfePreview, setNfePreview] = useState<NFePreviewData | null>(null);

  useEffect(() => {
    setNfNumberInput(settings.nextNF ?? 3812);
  }, [settings.nextNF]);

  useEffect(() => {
    if (!selectedClientId && nfEligibleCompanies.length > 0) {
      setSelectedClientId(nfEligibleCompanies[0].id);
    }
  }, [nfEligibleCompanies, selectedClientId]);

  const handleOpenPreview = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const client = companies.find((c) => c.id === selectedClientId);
    if (!client) {
      setError('Selecione um cliente habilitado para emissão de NF-e.');
      return;
    }

    if (!startDate || !endDate || startDate > endDate) {
      setError('Informe um período de datas válido.');
      return;
    }

    const periodOrders = client.orders
      .filter((o) => {
        if (o.status !== 'confirmed') return false;
        const d = o.date.split('T')[0];
        return d >= startDate && d <= endDate;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    if (periodOrders.length === 0) {
      setError(
        `Nenhum pedido confirmado encontrado para ${client.name} entre ${formatDateBR(
          startDate
        )} e ${formatDateBR(endDate)}.`
      );
      return;
    }

    const items = buildNFeItems(client, periodOrders, products);
    if (items.length === 0) {
      setError('Os pedidos do período não possuem itens válidos para a nota.');
      return;
    }

    const totalAmount = items.reduce((sum, it) => sum + it.total, 0);
    const totalUnits = items.reduce((sum, it) => sum + it.totalUnits, 0);
    const totalKg = items.reduce((sum, it) => sum + it.totalKg, 0);

    setNfePreview({
      client,
      orders: periodOrders,
      items,
      nfNumber: Math.max(1, Number(nfNumberInput) || 1),
      totalAmount,
      totalUnits,
      totalKg,
    });
  };

  const [isEmitting, setIsEmitting] = useState(false);

  const handleConfirmAndDownloadXML = async () => {
    if (!nfePreview || isEmitting) return;
    setError('');
    setIsEmitting(true);

    let xmlContent: string;
    let nextNum: number;
    try {
      // O servidor gera o XML, grava o histórico (nfe_emissions) e incrementa a numeração
      const result = await api.confirmNfe({
        companyId: nfePreview.client.id,
        startDate,
        endDate,
        nfNumber: nfePreview.nfNumber,
        additionalInfo,
      });
      xmlContent = result.xml;
      nextNum = result.nextNF;
    } catch (err: any) {
      setError(err?.message || 'Falha ao emitir a NF-e no servidor.');
      setIsEmitting(false);
      return;
    }

    const blob = new Blob([xmlContent], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = nfePreview.client.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    link.href = url;
    link.download = `NFe_${nfePreview.nfNumber}_${safeName}.xml`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onUpdateNextNF(nextNum);
    setNfNumberInput(nextNum);
    setSuccessMsg(
      `XML da NF-e nº ${nfePreview.nfNumber} (${nfePreview.client.name}) gerado com sucesso! Próxima numeração: #${nextNum}.`
    );
    setNfePreview(null);
    setIsEmitting(false);
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Emissão de Nota Fiscal (NF-e XML 4.00)
        </h2>
        <p className="text-sm text-slate-500">
          Consolide pedidos confirmados no período, confira a planilha prévia e gere o XML para transmissão.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
          <ExclamationCircleIcon className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-sm text-emerald-800">
          <CheckCircleIcon className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      <Card className="p-6">
        <form onSubmit={handleOpenPreview} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <Select
                label="Cliente Destinatário (Emite NF-e)"
                value={selectedClientId}
                onChange={(e) => {
                  setSelectedClientId(e.target.value);
                  setError('');
                  setSuccessMsg('');
                }}
              >
                <option value="">-- Selecione um cliente --</option>
                {nfEligibleCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type === 'PJ' ? c.cnpj : c.cpf})
                  </option>
                ))}
              </Select>
            </div>

            <Input
              label="Data Inicial"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />

            <Input
              label="Data Final"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Informações Complementares da Nota (opcional)
              </label>
              <textarea
                rows={3}
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder="Ex: Referente aos fornecimentos da quinzena..."
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
              />
            </div>

            <div>
              <Input
                label="Número da Próxima Nota (Série 1)"
                type="number"
                min={1}
                value={nfNumberInput}
                onChange={(e) =>
                  setNfNumberInput(Math.max(1, Number(e.target.value) || 1))
                }
                required
              />
              <p className="text-xs text-slate-500 mt-1.5">
                Série fixa em <strong>1</strong>. A numeração só avança após confirmação na planilha de conferência.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <Button type="submit" disabled={nfEligibleCompanies.length === 0}>
              <DocumentTextIcon className="h-4 w-4" />
              Gerar XML da NF-e
            </Button>
          </div>
        </form>
      </Card>

      {nfEligibleCompanies.length === 0 && (
        <Card className="p-6 text-center text-sm text-slate-500">
          Nenhum cliente está marcado com <strong>Emite NF-e</strong> no cadastro.
        </Card>
      )}

      {nfePreview &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setNfePreview(null)}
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
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      Conferência de Emissão — NF-e nº {nfePreview.nfNumber}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">
                      Série 1 · {nfePreview.client.name} ·{' '}
                      <span className="font-mono">
                        {nfePreview.client.type === 'PJ'
                          ? nfePreview.client.cnpj
                          : nfePreview.client.cpf}
                      </span>{' '}
                      · {formatDateBR(startDate)} a {formatDateBR(endDate)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNfePreview(null)}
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
                      {nfePreview.orders.length}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Unidades Somadas</p>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {nfePreview.totalUnits} un
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Peso Total Estimado</p>
                    <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                      {nfePreview.totalKg.toLocaleString('pt-BR', {
                        minimumFractionDigits: 3,
                        maximumFractionDigits: 3,
                      })}{' '}
                      kg
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-slate-500">Valor Total da NF-e</p>
                    <p className="text-lg font-bold text-orange-600 font-mono tabular-nums mt-0.5">
                      {formatBRL(nfePreview.totalAmount)}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
                    <h4 className="text-sm font-bold text-slate-900">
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
                        {nfePreview.items.map((item, idx) => (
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
                              {item.uCom === 'KG'
                                ? 'Por Peso (KG)'
                                : 'Por Unidade'}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">
                              {item.uCom}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {item.qCom.toFixed(4)} {item.uCom}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {formatBRL(item.vUnCom)}/{item.uCom === 'KG' ? 'kg' : 'un'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                              {formatBRL(item.total)}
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
                            {nfePreview.totalUnits}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {nfePreview.totalKg.toLocaleString('pt-BR', {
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
                            {formatBRL(nfePreview.totalAmount)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
                    <h4 className="text-sm font-bold text-slate-900">
                      Detalhamento dos Pedidos no Período ({nfePreview.orders.length})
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
                        {nfePreview.orders.map((order) => {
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
                                {formatBRL(orderVal)}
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
                  <span className="font-mono">{settings.ie || '0019419260070'}</span>
                </p>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <p className="text-xs text-slate-500">
                  Ao confirmar, o XML da NF-e #{nfePreview.nfNumber} será gerado e a próxima numeração avançará para #{nfePreview.nfNumber + 1}.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setNfePreview(null)}
                  >
                    Cancelar
                  </Button>
                  <Button type="button" onClick={handleConfirmAndDownloadXML} disabled={isEmitting}>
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
