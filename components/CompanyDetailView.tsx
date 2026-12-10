import React, { useState, useEffect } from 'react';
import { Company, Product, CompanyProductSetting, ProductPriceUnit } from '../types';
import {
  ChevronLeftIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ArrowDownTrayIcon,
} from './Icons';
import Card from './common/Card';
import Input from './common/Input';
import Button from './common/Button';
import Avatar from './common/Avatar';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import { maskCPF, maskCNPJ, maskPhone, maskCEP } from '../src/lib/masks';
import { validateCPF, validateCNPJ } from '../src/lib/validations';
import RecurringOrderConfigComponent from './RecurringOrderConfig';

interface CompanyDetailViewProps {
  company: Company;
  products: Product[];
  onUpdate: (updatedCompany: Company) => void;
  onUpdateProductSettings: (companyId: string, settings: CompanyProductSetting[]) => void;
  onBack: () => void;
  existingCompanies: Company[];
  onOpenMonthlyReport?: (companyId: string) => void;
}

const CompanyDetailView: React.FC<CompanyDetailViewProps> = ({
  company,
  products,
  onUpdate,
  onUpdateProductSettings,
  onBack,
  existingCompanies,
  onOpenMonthlyReport,
}) => {
  const [activeTab, setActiveTab] = useState<'dadosGerais' | 'preco' | 'recorrencia'>('dadosGerais');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
  };

  useEffect(() => {
    if (!company.orderScheduling && activeTab === 'recorrencia') {
      setActiveTab('dadosGerais');
    }
  }, [company.orderScheduling, activeTab]);

  const availableProductsForRecurrence = products.filter((p) =>
    company.productSettings?.some((s) => s.productId === p.id && s.buys)
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header + Underline Tabs */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
              title="Voltar para clientes"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <Avatar src={company.logoUrl} name={company.name} size="md" />
            <div className="min-w-0">
              <h1 className="text-lg font-display font-semibold text-slate-900 truncate leading-tight">
                {company.name}
              </h1>
              <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5 truncate">
                {company.type === 'PF' ? company.cpf || 'Não informado' : company.cnpj || 'Sem CNPJ'}
              </p>
            </div>
          </div>

          {onOpenMonthlyReport && (
            <Button
              variant="secondary"
              className="px-3.5 py-2 text-xs self-start sm:self-auto whitespace-nowrap shrink-0"
              onClick={() => onOpenMonthlyReport(company.id)}
              title="Abrir fechamento mensal em PDF deste cliente"
            >
              <ArrowDownTrayIcon className="h-4 w-4" />
              Fechamento Mensal (PDF)
            </Button>
          )}
        </div>

        {/* Underline Tab Navigation */}
        <nav
          aria-label="Seções do cliente"
          className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto overflow-y-hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab('dadosGerais')}
            className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'dadosGerais'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            Dados Gerais
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preco')}
            className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'preco'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            Tabela de Preços
          </button>
          {company.orderScheduling && (
            <button
              type="button"
              onClick={() => setActiveTab('recorrencia')}
              className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                activeTab === 'recorrencia'
                  ? 'border-orange-600 text-orange-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              Recorrência
            </button>
          )}
        </nav>
      </div>

      <SaveSuccessPopup
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      {/* Tab Content */}
      <div>
        {activeTab === 'dadosGerais' && (
          <GeneralDataTab
            company={company}
            onUpdate={(c) => {
              onUpdate(c);
              showSuccess('Dados atualizados com sucesso.');
            }}
            existingCompanies={existingCompanies}
          />
        )}
        {activeTab === 'preco' && (
          <ProductSettingsTab
            company={company}
            allProducts={products}
            onUpdate={(newSettings) => {
              onUpdateProductSettings(company.id, newSettings);
              showSuccess('Tabela de preços atualizada com sucesso.');
            }}
          />
        )}
        {activeTab === 'recorrencia' && (
          <RecurringOrderConfigComponent
            companyName={company.name}
            recurringOrders={company.recurringOrders}
            availableProducts={availableProductsForRecurrence}
            onUpdate={(newOrders) => {
              onUpdate({ ...company, recurringOrders: newOrders });
              showSuccess('Configuração de recorrência salva.');
            }}
          />
        )}
      </div>
    </div>
  );
};

const ProductSettingsTab = ({
  company,
  allProducts,
  onUpdate,
}: {
  company: Company;
  allProducts: Product[];
  onUpdate: (settings: CompanyProductSetting[]) => void;
}) => {
  const [settings, setSettings] = useState<CompanyProductSetting[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    setSettings(company.productSettings || []);
    setHasChanges(false);
  }, [company]);

  const getDefaultPriceUnit = (_productId: string): ProductPriceUnit => {
    return 'UNID';
  };

  const handleSettingChange = (
    productId: string,
    field: 'buys' | 'price' | 'priceUnit',
    value: boolean | number | ProductPriceUnit
  ) => {
    setSettings((currentSettings) => {
      const settingIndex = currentSettings.findIndex((s) => s.productId === productId);
      const newSettings = [...currentSettings];
      const fallbackUnit = getDefaultPriceUnit(productId);

      if (settingIndex > -1) {
        newSettings[settingIndex] = {
          ...newSettings[settingIndex],
          priceUnit: newSettings[settingIndex].priceUnit || fallbackUnit,
          [field]: value,
        };
      } else {
        newSettings.push({
          productId,
          buys: field === 'buys' ? (value as boolean) : false,
          price: field === 'price' ? (value as number) : 0,
          priceUnit: field === 'priceUnit' ? (value as ProductPriceUnit) : fallbackUnit,
        });
      }
      return newSettings;
    });
    setHasChanges(true);
  };

  const handleSave = () => {
    onUpdate(settings);
    setHasChanges(false);
  };

  const handleCancel = () => {
    setSettings(company.productSettings || []);
    setHasChanges(false);
  };

  const mergedSettings = allProducts.map((product) => {
    const existingSetting = settings.find((s) => s.productId === product.id);
    const defaultUnit = getDefaultPriceUnit(product.id);
    const setting: CompanyProductSetting = existingSetting
      ? { ...existingSetting, priceUnit: existingSetting.priceUnit || defaultUnit }
      : { productId: product.id, buys: false, price: 0, priceUnit: defaultUnit };

    return {
      product,
      setting,
    };
  });

  return (
    <Card className="overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-display font-semibold text-slate-900">
            Tabela de Preços por Produto
          </h3>
          <p className="text-xs text-slate-500">
            Marque os produtos contratados, escolha se a cobrança é por Unidade ou Kg e informe o valor praticado.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/70">
              <th className="py-3 px-6 text-xs font-medium text-slate-500">Produto</th>
              <th className="py-3 px-4 text-xs font-medium text-slate-500 text-center w-24">
                Compra
              </th>
              <th className="py-3 px-4 text-xs font-medium text-slate-500 text-center w-36">
                Tipo de Preço
              </th>
              <th className="py-3 px-6 text-xs font-medium text-slate-500 text-right w-48">
                Preço
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {mergedSettings.map(({ product, setting }) => {
              const priceUnit: ProductPriceUnit = setting.priceUnit || 'UNID';

              return (
                <tr key={product.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-6 text-sm font-medium text-slate-900">
                    {product.name}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <input
                      type="checkbox"
                      checked={setting.buys}
                      onChange={(e) =>
                        handleSettingChange(product.id, 'buys', e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                    />
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div
                      className={`inline-grid grid-cols-2 gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200/70 ${
                        !setting.buys ? 'opacity-40 pointer-events-none' : ''
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!setting.buys}
                        onClick={() =>
                          handleSettingChange(product.id, 'priceUnit', 'UNID')
                        }
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          priceUnit === 'UNID'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Unid.
                      </button>
                      <button
                        type="button"
                        disabled={!setting.buys}
                        onClick={() =>
                          handleSettingChange(product.id, 'priceUnit', 'KG')
                        }
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          priceUnit === 'KG'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        Kg
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-6">
                    <div
                      className={`flex items-center bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/15 transition-colors ${
                        !setting.buys ? 'opacity-40 bg-slate-50' : ''
                      }`}
                    >
                      <span className="text-xs font-mono text-slate-400 mr-1.5 select-none">
                        R$
                      </span>
                      <input
                        type="text"
                        value={
                          setting.price === 0
                            ? ''
                            : setting.price.toLocaleString('pt-BR', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                        }
                        onChange={(e) => {
                          const rawValue = e.target.value.replace(/\D/g, '');
                          if (rawValue === '') {
                            handleSettingChange(product.id, 'price', 0);
                            return;
                          }
                          const numValue = parseFloat(rawValue) / 100;
                          handleSettingChange(product.id, 'price', numValue);
                        }}
                        disabled={!setting.buys}
                        placeholder="0,00"
                        className="w-full bg-transparent text-sm font-mono tabular-nums text-slate-900 outline-none placeholder:text-slate-300 text-right"
                      />
                      <span className="text-[11px] font-mono text-slate-400 ml-1.5 select-none shrink-0">
                        /{priceUnit === 'KG' ? 'kg' : 'un'}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3">
        <Button type="button" variant="secondary" onClick={handleCancel} disabled={!hasChanges}>
          Descartar
        </Button>
        <Button type="button" onClick={handleSave} disabled={!hasChanges}>
          Salvar Preços
        </Button>
      </div>
    </Card>
  );
};

const GeneralDataTab = ({
  company,
  onUpdate,
  existingCompanies,
}: {
  company: Company;
  onUpdate: (c: Company) => void;
  existingCompanies: Company[];
}) => {
  const [formData, setFormData] = useState(company);
  const [isLoadingCep, setIsLoadingCep] = useState(false);
  const [isConsultingCnpj, setIsConsultingCnpj] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [cnpjFeedback, setCnpjFeedback] = useState<string | null>(null);
  const [isCnpjValid, setIsCnpjValid] = useState<boolean | null>(null);
  const [isCpfValid, setIsCpfValid] = useState<boolean | null>(null);
  const [cpfNotInformed, setCpfNotInformed] = useState<boolean>(
    company.type === 'PF' && !(company.cpf || '').trim()
  );

  useEffect(() => {
    setFormData(company);
    setIsCnpjValid(null);
    setIsCpfValid(null);
    setCpfNotInformed(company.type === 'PF' && !(company.cpf || '').trim());
    setValidationError(null);
    setCnpjFeedback(null);
  }, [company]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    let maskedValue = value;

    if (type === 'checkbox') {
      const isChecked = checked;
      setFormData((prev) => {
        const newData = { ...prev, [name]: isChecked };
        if (name === 'doorSale' && isChecked) {
          newData.orderScheduling = false;
        }
        return newData;
      });
      return;
    }

    if (name === 'cpf') {
      maskedValue = maskCPF(value);
      setIsCpfValid(null);
      setValidationError(null);
    }
    if (name === 'cnpj') {
      maskedValue = maskCNPJ(value);
      setIsCnpjValid(null);
      setValidationError(null);
      setCnpjFeedback(null);
    }
    if (name === 'phone') maskedValue = maskPhone(value);
    if (name === 'cep') maskedValue = maskCEP(value);
    if (name === 'uf') maskedValue = value.toUpperCase().slice(0, 2);

    setFormData((prev) => {
      const newData = { ...prev, [name]: maskedValue };
      if (name === 'inscricaoEstadual' && !maskedValue) {
        newData.emiteNF = false;
      }
      return newData;
    });
  };

  const handleConsultCnpj = async () => {
    const cnpj = (formData.cnpj || '').replace(/\D/g, '');
    if (cnpj.length !== 14) {
      setIsCnpjValid(false);
      setValidationError('Informe um CNPJ completo com 14 dígitos para consultar.');
      return;
    }

    if (!validateCNPJ(cnpj)) {
      setIsCnpjValid(false);
      setValidationError('CNPJ inválido.');
      return;
    }

    setIsConsultingCnpj(true);
    setValidationError(null);
    setCnpjFeedback(null);
    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      if (response.ok) {
        const data = await response.json();
        setIsCnpjValid(true);
        setFormData((prev) => ({
          ...prev,
          name: data.razao_social || data.nome_fantasia || prev.name,
          address: data.logradouro || prev.address,
          number: data.numero || prev.number,
          bairro: data.bairro || prev.bairro,
          cep: data.cep ? maskCEP(String(data.cep)) : prev.cep,
          municipio: data.municipio || prev.municipio,
          uf: data.uf || prev.uf,
          phone: data.ddd_telefone_1 ? maskPhone(String(data.ddd_telefone_1)) : prev.phone,
        }));
        setCnpjFeedback('Dados preenchidos a partir da Receita Federal.');
      } else {
        setIsCnpjValid(false);
        setValidationError('CNPJ não encontrado na base da Receita Federal.');
      }
    } catch {
      setValidationError('Não foi possível consultar a Receita Federal no momento.');
    } finally {
      setIsConsultingCnpj(false);
    }
  };

  const handleCpfBlur = () => {
    if (cpfNotInformed) return;
    const cpf = (formData.cpf || '').replace(/\D/g, '');
    if (cpf.length !== 11) return;

    if (validateCPF(cpf)) {
      setIsCpfValid(true);
      setValidationError(null);
    } else {
      setIsCpfValid(false);
      setValidationError('CPF inválido.');
    }
  };

  const handleCepBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const cep = e.target.value.replace(/\D/g, '');
    if (cep.length !== 8) return;
    setIsLoadingCep(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      if (!response.ok) throw new Error('Erro CEP');
      const data = await response.json();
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
      // Silencioso para não bloquear preenchimento manual
    } finally {
      setIsLoadingCep(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!formData.name.trim()) {
      setValidationError('Informe o Nome / Razão Social do cliente.');
      return;
    }

    const cnpj = formData.cnpj?.replace(/\D/g, '');
    const cpf = cpfNotInformed ? '' : formData.cpf?.replace(/\D/g, '');

    const isDuplicate = existingCompanies.some((c) => {
      if (c.id === company.id) return false;
      if (formData.type === 'PJ' && cnpj && c.cnpj?.replace(/\D/g, '') === cnpj) return true;
      if (formData.type === 'PF' && !cpfNotInformed && cpf && c.cpf?.replace(/\D/g, '') === cpf)
        return true;
      return false;
    });

    if (isDuplicate) {
      setValidationError('Já existe um cliente cadastrado com este CPF/CNPJ.');
      return;
    }

    if (formData.type === 'PJ') {
      if (!validateCNPJ(formData.cnpj || '')) {
        setValidationError('CNPJ inválido.');
        return;
      }
    } else if (!cpfNotInformed) {
      if (!validateCPF(formData.cpf || '')) {
        setValidationError('CPF inválido.');
        return;
      }
    }

    onUpdate({ ...formData, cpf: cpfNotInformed ? '' : formData.cpf });
  };

  return (
    <Card className="overflow-hidden">
      {/* Underline Tabs: PJ / PF (igual ao cadastro de Novo Cliente) */}
      <nav
        aria-label="Tipo de cadastro"
        className="px-6 sm:px-7 pt-4 flex items-center gap-6 border-b border-slate-200 overflow-x-auto overflow-y-hidden"
      >
        <button
          type="button"
          onClick={() => {
            setValidationError(null);
            setCnpjFeedback(null);
            setIsCpfValid(null);
            setCpfNotInformed(false);
            setFormData((prev) => ({
              ...prev,
              type: 'PJ',
              cpf: '',
            }));
          }}
          className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
            formData.type === 'PJ'
              ? 'border-orange-600 text-orange-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          Pessoa Jurídica (PJ)
        </button>
        <button
          type="button"
          onClick={() => {
            setValidationError(null);
            setCnpjFeedback(null);
            setIsCnpjValid(null);
            setFormData((prev) => ({
              ...prev,
              type: 'PF',
              cnpj: '',
              inscricaoEstadual: '',
              emiteNF: false,
            }));
          }}
          className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
            formData.type === 'PF'
              ? 'border-orange-600 text-orange-600 font-semibold'
              : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          Pessoa Física (PF)
        </button>
      </nav>

      <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-4">
        {formData.type === 'PJ' ? (
          <>
            {/* PJ Linha 1: CNPJ + Consultar CNPJ */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
              <div className="sm:col-span-8 relative">
                <Input
                  label="CNPJ"
                  name="cnpj"
                  placeholder="00.000.000/0001-00"
                  value={formData.cnpj || ''}
                  onChange={handleChange}
                  className={`font-mono tabular-nums pr-9 ${
                    isCnpjValid === false
                      ? 'border-red-500'
                      : isCnpjValid === true
                      ? 'border-emerald-500'
                      : ''
                  }`}
                />
                {isConsultingCnpj && (
                  <div className="absolute right-3 top-[34px]">
                    <div className="animate-spin h-4 w-4 border-2 border-orange-600 border-t-transparent rounded-full" />
                  </div>
                )}
                {isCnpjValid === true && !isConsultingCnpj && (
                  <CheckCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-emerald-600" />
                )}
                {isCnpjValid === false && !isConsultingCnpj && (
                  <ExclamationCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-red-600" />
                )}
              </div>
              <div className="sm:col-span-4">
                <button
                  type="button"
                  onClick={handleConsultCnpj}
                  disabled={isConsultingCnpj}
                  className="w-full h-[42px] px-4 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {isConsultingCnpj ? 'Consultando...' : 'Consultar CNPJ'}
                </button>
              </div>
            </div>

            {/* PJ Linha 2: Nome / Razão Social + Inscrição Estadual (IE) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Nome / Razão Social"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Ex: Padaria Doce Pão"
              />
              <Input
                label="Inscrição Estadual (IE)"
                name="inscricaoEstadual"
                value={formData.inscricaoEstadual || ''}
                onChange={handleChange}
                placeholder="Isento ou número da IE"
                className="font-mono tabular-nums"
              />
            </div>

            {/* PJ Linha 3: Telefone + CEP */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Telefone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="(11) 99999-9999"
                className="font-mono tabular-nums"
              />
              <Input
                label={isLoadingCep ? 'CEP (buscando...)' : 'CEP'}
                name="cep"
                value={formData.cep}
                onChange={handleChange}
                onBlur={handleCepBlur}
                placeholder="00000-000"
                className="font-mono tabular-nums"
              />
            </div>
          </>
        ) : (
          <>
            {/* PF Linha 1: Nome Completo + CPF */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-7">
                <Input
                  label="Nome Completo"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Ex: João da Silva"
                />
              </div>
              <div className="sm:col-span-5 relative">
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="pf-cpf-edit" className="block text-xs font-medium text-slate-600">
                    CPF
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={cpfNotInformed}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setCpfNotInformed(checked);
                        setIsCpfValid(null);
                        setValidationError(null);
                        if (checked) {
                          setFormData((prev) => ({ ...prev, cpf: '' }));
                        }
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
                    />
                    <span>Não informado</span>
                  </label>
                </div>
                <input
                  id="pf-cpf-edit"
                  type="text"
                  name="cpf"
                  value={cpfNotInformed ? '' : formData.cpf || ''}
                  onChange={handleChange}
                  onBlur={handleCpfBlur}
                  disabled={cpfNotInformed}
                  placeholder={cpfNotInformed ? 'Não informado' : '000.000.000-00'}
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm font-mono tabular-nums pr-9 outline-none transition-colors ${
                    cpfNotInformed
                      ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                      : isCpfValid === false
                        ? 'bg-white border-red-500 text-slate-900 focus:border-red-500'
                        : isCpfValid === true
                          ? 'bg-white border-emerald-500 text-slate-900 focus:border-emerald-500'
                          : 'bg-white border-slate-200 text-slate-900 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15'
                  }`}
                />
                {!cpfNotInformed && isCpfValid === true && (
                  <CheckCircleIcon className="absolute right-3 top-[36px] h-4 w-4 text-emerald-600" />
                )}
                {!cpfNotInformed && isCpfValid === false && (
                  <ExclamationCircleIcon className="absolute right-3 top-[36px] h-4 w-4 text-red-600" />
                )}
              </div>
            </div>

            {/* PF Linha 2: Telefone + CEP */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Telefone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="(11) 99999-9999"
                className="font-mono tabular-nums"
              />
              <Input
                label={isLoadingCep ? 'CEP (buscando...)' : 'CEP'}
                name="cep"
                value={formData.cep}
                onChange={handleChange}
                onBlur={handleCepBlur}
                placeholder="00000-000"
                className="font-mono tabular-nums"
              />
            </div>
          </>
        )}

        <SaveSuccessPopup
          variant="error"
          title="Verifique os dados"
          message={validationError}
          onClose={() => setValidationError(null)}
        />

        {cnpjFeedback && !validationError && (
          <div className="bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-lg text-xs font-medium text-emerald-700 flex items-center gap-2">
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
            <span>{cnpjFeedback}</span>
          </div>
        )}

        {/* Logradouro + Número */}
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-8 sm:col-span-9">
            <Input
              label={isLoadingCep ? 'Buscando endereço...' : 'Logradouro'}
              name="address"
              value={formData.address}
              onChange={handleChange}
              disabled={isLoadingCep}
              placeholder="Rua, Avenida..."
            />
          </div>
          <div className="col-span-4 sm:col-span-3">
            <Input
              label="Número"
              name="number"
              value={formData.number || ''}
              onChange={handleChange}
              placeholder="S/N"
            />
          </div>
        </div>

        {/* Bairro + Município + UF */}
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-12 sm:col-span-5">
            <Input
              label="Bairro"
              name="bairro"
              value={formData.bairro || ''}
              onChange={handleChange}
              disabled={isLoadingCep}
            />
          </div>
          <div className="col-span-8 sm:col-span-5">
            <Input
              label="Município"
              name="municipio"
              value={formData.municipio || ''}
              onChange={handleChange}
              disabled={isLoadingCep}
            />
          </div>
          <div className="col-span-4 sm:col-span-2">
            <Input
              label="UF"
              name="uf"
              value={formData.uf || ''}
              onChange={handleChange}
              disabled={isLoadingCep}
              maxLength={2}
            />
          </div>
        </div>

        {/* Modalidades de Operação */}
        <div className="pt-3 border-t border-slate-100">
          <span className="block text-xs font-medium text-slate-600 mb-2.5">
            Modalidades de Operação
          </span>
          <div
            className={`grid gap-4 ${
              formData.type === 'PJ' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            <label
              className={`flex items-center gap-2.5 text-sm font-medium select-none ${
                formData.doorSale
                  ? 'text-slate-400 cursor-not-allowed'
                  : 'text-slate-700 cursor-pointer'
              }`}
              title={
                formData.doorSale
                  ? 'Desmarque Venda na Porta para usar programação recorrente'
                  : undefined
              }
            >
              <input
                type="checkbox"
                id="orderScheduling"
                name="orderScheduling"
                checked={!!formData.orderScheduling}
                disabled={!!formData.doorSale}
                onChange={handleChange}
                className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:opacity-40"
              />
              <span>Usa Programação</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                id="isRouteCustomer"
                name="isRouteCustomer"
                checked={!!formData.isRouteCustomer}
                onChange={handleChange}
                className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer"
              />
              <span>Cliente de Rota</span>
            </label>

            {formData.type === 'PJ' && (
              <label
                className={`flex items-center gap-2.5 text-sm font-medium select-none ${
                  !formData.inscricaoEstadual
                    ? 'text-slate-400 cursor-not-allowed'
                    : 'text-slate-700 cursor-pointer'
                }`}
                title={
                  !formData.inscricaoEstadual
                    ? 'Preencha a Inscrição Estadual (IE) para habilitar a emissão de NF-e'
                    : undefined
                }
              >
                <input
                  type="checkbox"
                  id="emiteNF"
                  name="emiteNF"
                  checked={!!formData.emiteNF}
                  disabled={!formData.inscricaoEstadual}
                  onChange={handleChange}
                  className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:opacity-40"
                />
                <span>Emite NF-e</span>
              </label>
            )}

            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                id="doorSale"
                name="doorSale"
                checked={!!formData.doorSale}
                onChange={handleChange}
                className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer"
              />
              <span>Venda na Porta</span>
            </label>
          </div>
          {formData.type === 'PJ' && !formData.inscricaoEstadual && (
            <p className="text-[11px] text-slate-400 mt-2">
              Preencha a Inscrição Estadual (IE) para habilitar a opção Emite NF-e.
            </p>
          )}
        </div>

        {/* Rodapé */}
        <div className="pt-3 border-t border-slate-100 flex justify-end">
          <Button type="submit" className="px-5 py-2.5">
            Salvar Dados Gerais
          </Button>
        </div>
      </form>
    </Card>
  );
};

export default CompanyDetailView;
