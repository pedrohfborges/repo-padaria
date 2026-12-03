import React, { useState, useEffect } from 'react';
import { Company, Product, CompanyProductSetting, ProductPriceUnit } from '../types';
import { PencilIcon, ChevronLeftIcon, CheckCircleIcon, ExclamationCircleIcon, DocumentTextIcon } from './Icons';
import Card from './common/Card';
import Input from './common/Input';
import Button from './common/Button';
import Avatar from './common/Avatar';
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
    setTimeout(() => setSuccessMessage(null), 3000);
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
            title="Voltar para clientes"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <Avatar src={company.logoUrl} name={company.name} size="lg" />
          <div>
            <h1 className="text-lg font-display font-semibold text-slate-900">
              {company.name}
            </h1>
            <p className="text-xs text-slate-500">
              <span>{company.type === 'PF' ? 'Pessoa Física (PF)' : 'Pessoa Jurídica (PJ)'}</span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="font-mono tabular-nums">
                {company.type === 'PF' ? company.cpf || 'Sem CPF' : company.cnpj || 'Sem CNPJ'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto max-w-full">
          {onOpenMonthlyReport && (
            <Button
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => onOpenMonthlyReport(company.id)}
              title="Abrir fechamento mensal em PDF deste cliente"
            >
              <DocumentTextIcon className="h-4 w-4" />
              Fechamento Mensal (PDF)
            </Button>
          )}

          {/* Segmented Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('dadosGerais')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'dadosGerais'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dados Gerais
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preco')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'preco'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tabela de Preços
            </button>
            {company.orderScheduling && (
              <button
                type="button"
                onClick={() => setActiveTab('recorrencia')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'recorrencia'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Recorrência
              </button>
            )}
          </div>
        </div>
      </div>

      {successMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2">
          <CheckCircleIcon className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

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

  const getDefaultPriceUnit = (productId: string): ProductPriceUnit => {
    const product = allProducts.find((p) => p.id === productId);
    return product?.unit?.toUpperCase() === 'KG' ? 'KG' : 'UNID';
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
              <th className="py-3 px-4 text-xs font-medium text-slate-500">Categoria</th>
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
              const priceUnit: ProductPriceUnit =
                setting.priceUnit || (product.unit?.toUpperCase() === 'KG' ? 'KG' : 'UNID');

              return (
                <tr key={product.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3 px-6 text-sm font-medium text-slate-900">
                    {product.name}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">{product.category}</td>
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
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(company);
  const [isLoadingCep, setIsLoadingCep] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isCnpjValid, setIsCnpjValid] = useState<boolean | null>(null);
  const [isCpfValid, setIsCpfValid] = useState<boolean | null>(null);

  useEffect(() => {
    setFormData(company);
    setIsCnpjValid(null);
    setIsCpfValid(null);
    setValidationError(null);
  }, [company, isEditing]);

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
    }
    if (name === 'phone') maskedValue = maskPhone(value);
    if (name === 'cep') maskedValue = maskCEP(value);

    setFormData((prev) => {
      const newData = { ...prev, [name]: maskedValue };
      if (name === 'inscricaoEstadual' && !maskedValue) {
        newData.emiteNF = false;
      }
      return newData;
    });
  };

  const handleCnpjBlur = async () => {
    const cnpj = (formData.cnpj || '').replace(/\D/g, '');
    if (cnpj.length !== 14) return;

    if (!validateCNPJ(cnpj)) {
      setIsCnpjValid(false);
      setValidationError('CNPJ inválido.');
      return;
    }

    setIsValidating(true);
    setValidationError(null);
    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      if (response.ok) {
        setIsCnpjValid(true);
      } else {
        setIsCnpjValid(false);
        setValidationError('CNPJ não encontrado na base da Receita Federal.');
      }
    } catch {
      setIsCnpjValid(true);
    } finally {
      setIsValidating(false);
    }
  };

  const handleCpfBlur = () => {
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
      if (data.erro) {
        setFormData((prev) => ({
          ...prev,
          address: '',
          bairro: '',
          municipio: '',
          uf: '',
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          address: data.logradouro || '',
          bairro: data.bairro || '',
          municipio: data.localidade || '',
          uf: data.uf || '',
        }));
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingCep(false);
    }
  };

  const handleSave = () => {
    const cnpj = formData.cnpj?.replace(/\D/g, '');
    const cpf = formData.cpf?.replace(/\D/g, '');

    const isDuplicate = existingCompanies.some((c) => {
      if (c.id === company.id) return false;
      if (formData.type === 'PJ' && cnpj && c.cnpj?.replace(/\D/g, '') === cnpj) return true;
      if (formData.type === 'PF' && cpf && c.cpf?.replace(/\D/g, '') === cpf) return true;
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
    } else {
      if (!validateCPF(formData.cpf || '')) {
        setValidationError('CPF inválido.');
        return;
      }
    }

    onUpdate(formData);
    setIsEditing(false);
  };

  return (
    <Card className="p-6">
      <div className="flex justify-between items-center pb-4 mb-6 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-display font-semibold text-slate-900">
            Dados Cadastrais
          </h3>
          <p className="text-xs text-slate-500">
            Identificação fiscal, endereço de entrega e parâmetros do cliente
          </p>
        </div>
        {!isEditing && (
          <Button variant="secondary" onClick={() => setIsEditing(true)}>
            <PencilIcon className="h-4 w-4" />
            Editar Dados
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isEditing && (
          <div className="md:col-span-2 mb-2">
            <span className="block text-xs font-medium text-slate-600 mb-1.5">
              Tipo de Cadastro
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg max-w-sm">
              <button
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, type: 'PJ' }))}
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  formData.type === 'PJ'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pessoa Jurídica (PJ)
              </button>
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    type: 'PF',
                    inscricaoEstadual: '',
                    emiteNF: false,
                  }))
                }
                className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  formData.type === 'PF'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pessoa Física (PF)
              </button>
            </div>
          </div>
        )}

        <InfoField
          label="Nome / Razão Social"
          value={formData.name}
          name="name"
          isEditing={isEditing}
          onChange={handleChange}
        />

        {formData.type === 'PJ' ? (
          <div className="relative">
            <InfoField
              label="CNPJ"
              value={formData.cnpj || ''}
              name="cnpj"
              isEditing={isEditing}
              onChange={handleChange}
              onBlur={handleCnpjBlur}
              className={`font-mono ${
                isCnpjValid === false
                  ? 'border-red-500'
                  : isCnpjValid === true
                  ? 'border-emerald-500'
                  : ''
              }`}
            />
            {isEditing && isValidating && (
              <div className="absolute right-3 top-[34px]">
                <div className="animate-spin h-4 w-4 border-2 border-orange-600 border-t-transparent rounded-full" />
              </div>
            )}
            {isEditing && isCnpjValid === true && !isValidating && (
              <CheckCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-emerald-600" />
            )}
            {isEditing && isCnpjValid === false && !isValidating && (
              <ExclamationCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-red-600" />
            )}
          </div>
        ) : (
          <div className="relative">
            <InfoField
              label="CPF"
              value={formData.cpf || ''}
              name="cpf"
              isEditing={isEditing}
              onChange={handleChange}
              onBlur={handleCpfBlur}
              className={`font-mono ${
                isCpfValid === false
                  ? 'border-red-500'
                  : isCpfValid === true
                  ? 'border-emerald-500'
                  : ''
              }`}
            />
            {isEditing && isCpfValid === true && (
              <CheckCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-emerald-600" />
            )}
            {isEditing && isCpfValid === false && (
              <ExclamationCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-red-600" />
            )}
          </div>
        )}

        {isEditing && validationError && (
          <div className="md:col-span-2 bg-red-50 border border-red-200 px-3.5 py-2 rounded-lg text-xs font-medium text-red-700">
            {validationError}
          </div>
        )}

        <div className="md:col-span-2 grid grid-cols-12 gap-3">
          <div className="col-span-12 sm:col-span-3">
            <InfoField
              label="CEP"
              value={formData.cep}
              name="cep"
              isEditing={isEditing}
              onChange={handleChange}
              onBlur={handleCepBlur}
              className="font-mono"
            />
          </div>
          <div className="col-span-8 sm:col-span-7">
            <InfoField
              label={isLoadingCep ? 'Buscando...' : 'Endereço'}
              value={formData.address}
              name="address"
              isEditing={isEditing}
              onChange={handleChange}
              disabled={isLoadingCep}
            />
          </div>
          <div className="col-span-4 sm:col-span-2">
            <InfoField
              label="Número"
              value={formData.number || ''}
              name="number"
              isEditing={isEditing}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <InfoField
            label="Bairro"
            value={formData.bairro || ''}
            name="bairro"
            isEditing={isEditing}
            onChange={handleChange}
            disabled={isLoadingCep}
          />
          <InfoField
            label="Município"
            value={formData.municipio || ''}
            name="municipio"
            isEditing={isEditing}
            onChange={handleChange}
            disabled={isLoadingCep}
          />
          <InfoField
            label="UF"
            value={formData.uf || ''}
            name="uf"
            isEditing={isEditing}
            onChange={handleChange}
            disabled={isLoadingCep}
          />
        </div>

        <InfoField
          label="Telefone"
          value={formData.phone}
          name="phone"
          isEditing={isEditing}
          onChange={handleChange}
          className="font-mono"
        />

        {formData.type === 'PJ' && (
          <InfoField
            label="Inscrição Estadual"
            value={formData.inscricaoEstadual || ''}
            name="inscricaoEstadual"
            isEditing={isEditing}
            onChange={handleChange}
            placeholder="Isento ou número da IE"
          />
        )}

        {/* Flags de Operação */}
        <div className="md:col-span-2 pt-4 mt-2 border-t border-slate-100">
          <span className="block text-xs font-medium text-slate-600 mb-2">
            Modalidades Ativas
          </span>
          {formData.type === 'PJ' && (
            <p className="text-xs text-amber-700 bg-amber-50/80 border border-amber-200/80 rounded-lg px-3 py-2 mb-3">
              Lembrete: a opção <strong>Emite NF-e</strong> só funciona quando o campo <strong>Inscrição Estadual</strong> estiver preenchido.
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FlagField
              id="doorSale"
              name="doorSale"
              label="Venda na porta"
              checked={!!formData.doorSale}
              isEditing={isEditing}
              onChange={handleChange}
            />
            <FlagField
              id="orderScheduling"
              name="orderScheduling"
              label="Recorrência"
              checked={!!formData.orderScheduling}
              disabled={!!formData.doorSale}
              isEditing={isEditing}
              onChange={handleChange}
            />
            <FlagField
              id="emiteNF"
              name="emiteNF"
              label="Emite NF-e"
              checked={!!formData.emiteNF}
              disabled={formData.type === 'PF' || !formData.inscricaoEstadual}
              isEditing={isEditing}
              onChange={handleChange}
            />
            <FlagField
              id="isRouteCustomer"
              name="isRouteCustomer"
              label="Cliente de Rota"
              checked={!!formData.isRouteCustomer}
              isEditing={isEditing}
              onChange={handleChange}
            />
          </div>
        </div>
      </div>

      {isEditing && (
        <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => setIsEditing(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSave}>
            Salvar Alterações
          </Button>
        </div>
      )}
    </Card>
  );
};

const FlagField = ({
  id,
  name,
  label,
  checked,
  disabled,
  isEditing,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) => {
  if (isEditing) {
    return (
      <label
        htmlFor={id}
        className={`flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 text-xs font-medium select-none ${
          disabled ? 'opacity-45 cursor-not-allowed bg-slate-50 text-slate-400' : 'text-slate-700 cursor-pointer hover:bg-slate-50'
        }`}
      >
        <input
          type="checkbox"
          id={id}
          name={name}
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500 cursor-pointer"
        />
        <span>{label}</span>
      </label>
    );
  }

  return (
    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p
        className={`text-xs font-semibold mt-0.5 ${
          checked ? 'text-emerald-700' : 'text-slate-400'
        }`}
      >
        {checked ? 'Ativo' : 'Inativo'}
      </p>
    </div>
  );
};

const InfoField = ({
  label,
  value,
  name,
  isEditing,
  onChange,
  className = '',
  ...props
}: {
  label: string;
  value: string;
  name: string;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
  [x: string]: any;
}) => {
  if (isEditing) {
    return (
      <Input
        label={label}
        name={name}
        value={value}
        onChange={onChange}
        className={className}
        {...props}
      />
    );
  }
  return (
    <div>
      <p className="text-xs font-medium text-slate-500 mb-1">{label}</p>
      <div
        className={`bg-slate-50 border border-slate-200/70 px-3.5 py-2 rounded-lg text-sm text-slate-900 min-h-[38px] flex items-center ${className}`}
      >
        {value || '—'}
      </div>
    </div>
  );
};

export default CompanyDetailView;
