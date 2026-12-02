import React, { useState, useEffect } from 'react';
import {
  Company,
  CompanyProductSetting,
  Product,
  ProductPriceUnit,
  RecurringOrderConfig,
} from '../types';
import Card from './common/Card';
import Button from './common/Button';
import Input from './common/Input';
import Avatar from './common/Avatar';
import RecurringOrderConfigPanel from './RecurringOrderConfig';
import { getProductGramsPerUnit, getSettingPriceUnit } from '../src/lib/pricing';
import { maskCEP, maskCNPJ, maskCPF, maskPhone } from '../src/lib/masks';
import {
  ChevronLeftIcon,
  CheckIcon,
  ArrowDownTrayIcon,
} from './Icons';

interface CompanyDetailViewProps {
  company: Company;
  products: Product[];
  onBack: () => void;
  onUpdateCompany: (updated: Company) => void;
  onUpdateProductSettings: (companyId: string, settings: CompanyProductSetting[]) => void;
  onUpdateRecurringOrders: (companyId: string, recurringOrders: RecurringOrderConfig[]) => void;
  onOpenMonthlyClosing?: (companyId: string) => void;
}

const CompanyDetailView: React.FC<CompanyDetailViewProps> = ({
  company,
  products,
  onBack,
  onUpdateCompany,
  onUpdateProductSettings,
  onUpdateRecurringOrders,
  onOpenMonthlyClosing,
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'pricing' | 'recurrence'>('general');
  const [formData, setFormData] = useState<Company>({ ...company });
  const [priceSettings, setPriceSettings] = useState<CompanyProductSetting[]>(
    company.productSettings || []
  );
  const [savedNotice, setSavedNotice] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);

  useEffect(() => {
    setFormData({ ...company });
    setPriceSettings(company.productSettings || []);
  }, [company]);

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2400);
  };

  const handleLookupCNPJ = async () => {
    const clean = (formData.cnpj || '').replace(/\D/g, '');
    if (clean.length !== 14) return;
    setIsLookingUp(true);
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${clean}`);
      if (!res.ok) return;
      const data = await res.json();
      setFormData((prev) => ({
        ...prev,
        name: data.nome_fantasia || data.razao_social || prev.name,
        cep: data.cep ? maskCEP(String(data.cep)) : prev.cep,
        address: data.logradouro || prev.address,
        number: data.numero || prev.number,
        bairro: data.bairro || prev.bairro,
        municipio: data.municipio || prev.municipio,
        uf: data.uf || prev.uf,
        phone: data.ddd_telefone_1 ? maskPhone(data.ddd_telefone_1) : prev.phone,
      }));
    } catch {
      // ignore error
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleLookupCEP = async (rawCep: string) => {
    const clean = rawCep.replace(/\D/g, '');
    if (clean.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json();
      if (!data.erro) {
        setFormData((prev) => ({
          ...prev,
          address: data.logradouro || prev.address,
          bairro: data.bairro || prev.bairro,
          municipio: data.localidade || prev.municipio,
          uf: data.uf || prev.uf,
        }));
      }
    } catch {
      // ignore
    }
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCompany({
      ...formData,
      productSettings: priceSettings,
    });
    showNotice('Dados cadastrais salvos.');
  };

  const getProductRowSetting = (product: Product): CompanyProductSetting => {
    const found = priceSettings.find((s) => s.productId === product.id);
    if (found) {
      return {
        ...found,
        priceUnit: getSettingPriceUnit(found, product),
      };
    }
    return {
      productId: product.id,
      buys: false,
      price: 0,
      priceUnit: 'UNID',
    };
  };

  const updateProductRowSetting = (
    product: Product,
    patch: Partial<CompanyProductSetting>
  ) => {
    setPriceSettings((prev) => {
      const current = prev.find((s) => s.productId === product.id) || {
        productId: product.id,
        buys: false,
        price: 0,
        priceUnit: 'UNID' as ProductPriceUnit,
      };
      const updated = { ...current, ...patch };
      const others = prev.filter((s) => s.productId !== product.id);
      return [...others, updated];
    });
  };

  const handleSavePricing = () => {
    onUpdateProductSettings(company.id, priceSettings);
    showNotice('Tabela de preços salva.');
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer shrink-0"
            title="Voltar para Clientes"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <Avatar src={company.logoUrl} name={company.name} size="md" />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{company.name}</h2>
            <p className="text-xs text-slate-500 font-mono truncate">
              {company.type === 'PJ' ? company.cnpj : company.cpf}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 mr-2">
              <CheckIcon className="h-4 w-4" />
              {savedNotice}
            </span>
          )}
          {onOpenMonthlyClosing && (
            <Button
              variant="secondary"
              onClick={() => onOpenMonthlyClosing(company.id)}
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              Fechamento Mensal (PDF)
            </Button>
          )}
        </div>
      </div>

      <div className="border-b border-slate-200 flex gap-6">
        {(
          [
            { id: 'general', label: 'Dados Gerais' },
            { id: 'pricing', label: 'Tabela de Preços' },
            { id: 'recurrence', label: 'Recorrência' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-orange-600 text-orange-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'general' && (
        <Card className="p-6">
          <form onSubmit={handleSaveGeneral} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="sm:col-span-2">
                <Input
                  label={formData.type === 'PJ' ? 'CNPJ' : 'CPF'}
                  value={formData.type === 'PJ' ? formData.cnpj || '' : formData.cpf || ''}
                  onChange={(e) => {
                    const val =
                      formData.type === 'PJ'
                        ? maskCNPJ(e.target.value)
                        : maskCPF(e.target.value);
                    setFormData((prev) =>
                      prev.type === 'PJ' ? { ...prev, cnpj: val } : { ...prev, cpf: val }
                    );
                  }}
                />
              </div>
              {formData.type === 'PJ' && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleLookupCNPJ}
                  disabled={isLookingUp}
                >
                  {isLookingUp ? 'Consultando...' : 'Consultar CNPJ'}
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Nome / Razão Social"
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, name: e.target.value }))
                }
                required
              />
              <Input
                label="Inscrição Estadual (IE)"
                value={formData.inscricaoEstadual || ''}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    inscricaoEstadual: e.target.value,
                  }))
                }
              />
              <Input
                label="Telefone"
                value={formData.phone}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, phone: maskPhone(e.target.value) }))
                }
              />
              <Input
                label="CEP"
                value={formData.cep}
                onChange={(e) => {
                  const masked = maskCEP(e.target.value);
                  setFormData((prev) => ({ ...prev, cep: masked }));
                  handleLookupCEP(masked);
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="sm:col-span-3">
                <Input
                  label="Logradouro"
                  value={formData.address}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, address: e.target.value }))
                  }
                />
              </div>
              <Input
                label="Número"
                value={formData.number || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, number: e.target.value }))
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Bairro"
                value={formData.bairro || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, bairro: e.target.value }))
                }
              />
              <Input
                label="Município"
                value={formData.municipio || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, municipio: e.target.value }))
                }
              />
              <Input
                label="UF"
                value={formData.uf || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, uf: e.target.value.toUpperCase() }))
                }
                maxLength={2}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.orderScheduling)}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      orderScheduling: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                Usa Programação
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.isRouteCustomer)}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      isRouteCustomer: e.target.checked,
                    }))
                  }
                  className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                Cliente de Rota
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.emiteNF)}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, emiteNF: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                Emite NF-e
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.doorSale)}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, doorSale: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                />
                Venda na Porta
              </label>
            </div>

            <div className="flex justify-end pt-4 border-t border-slate-100">
              <Button type="submit">Salvar Dados Gerais</Button>
            </div>
          </form>
        </Card>
      )}

      {activeTab === 'pricing' && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Tabela de Preços Personalizada
              </h3>
              <p className="text-xs text-slate-500">
                Defina os produtos comprados por este cliente e se a cobrança é por Unidade ou por KG.
              </p>
            </div>
            <Button onClick={handleSavePricing}>Salvar Tabela de Preços</Button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4 w-20 text-center">Compra</th>
                  <th className="py-3 px-4">Produto</th>
                  <th className="py-3 px-4 text-center">Cobrança</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {products.map((product) => {
                  const rowSetting = getProductRowSetting(product);
                  const grams = getProductGramsPerUnit(product);
                  const unitEquivalent =
                    rowSetting.priceUnit === 'KG'
                      ? rowSetting.price * (grams / 1000)
                      : rowSetting.price;

                  return (
                    <tr key={product.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={rowSetting.buys}
                          onChange={(e) =>
                            updateProductRowSetting(product, { buys: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-900">{product.name}</span>
                        <span className="ml-2 text-xs text-slate-400 font-mono">
                          ({grams}g/un)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-50">
                          <button
                            type="button"
                            onClick={() =>
                              updateProductRowSetting(product, { priceUnit: 'UNID' })
                            }
                            className={`px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                              rowSetting.priceUnit === 'UNID'
                                ? 'bg-orange-600 text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            Unid.
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateProductRowSetting(product, { priceUnit: 'KG' })
                            }
                            className={`px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                              rowSetting.priceUnit === 'KG'
                                ? 'bg-orange-600 text-white'
                                : 'text-slate-600 hover:bg-white'
                            }`}
                          >
                            Kg
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-col items-end">
                          <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15">
                            <span className="px-2 text-xs text-slate-400">R$</span>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={rowSetting.price}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                updateProductRowSetting(product, {
                                  price: val,
                                  buys: val > 0 ? true : rowSetting.buys,
                                });
                              }}
                              className="w-24 py-1.5 pr-1 text-right text-sm font-mono tabular-nums text-slate-900 outline-none"
                            />
                            <span className="px-2 py-1.5 bg-slate-50 border-l border-slate-200 text-xs font-medium text-slate-500">
                              /{rowSetting.priceUnit === 'KG' ? 'kg' : 'un'}
                            </span>
                          </div>
                          {rowSetting.priceUnit === 'KG' && rowSetting.price > 0 && (
                            <span className="text-[11px] text-slate-400 font-mono mt-1">
                              ≈{' '}
                              {unitEquivalent.toLocaleString('pt-BR', {
                                style: 'currency',
                                currency: 'BRL',
                              })}
                              /un
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === 'recurrence' && (
        <RecurringOrderConfigPanel
          company={company}
          products={products}
          onSave={(updated) => {
            onUpdateRecurringOrders(company.id, updated);
            showNotice('Recorrência atualizada.');
          }}
        />
      )}
    </div>
  );
};

export default CompanyDetailView;
