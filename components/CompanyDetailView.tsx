import React, { useState, useEffect, useMemo } from 'react';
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
import RecurringOrderConfigComponent, {
  EditableRule,
  normalizeRulesForPeriod,
  serializeEditableRules,
} from './RecurringOrderConfig';

interface CompanyDetailViewProps {
  company: Company;
  products: Product[];
  onUpdate: (updatedCompany: Company) => void;
  onUpdateProductSettings: (companyId: string, settings: CompanyProductSetting[]) => void;
  onBack: () => void;
  existingCompanies: Company[];
  onOpenMonthlyReport?: (companyId: string) => void;
}

const normalizeStr = (val?: string) => (val || '').trim();

const normalizeProductSettingsSnapshot = (
  settings: CompanyProductSetting[] | undefined,
  allProducts: Product[]
) =>
  allProducts.map((p) => {
    const found = (settings || []).find((s) => s.productId === p.id);
    return {
      productId: p.id,
      buys: !!found?.buys,
      price: Number(found?.price || 0),
      priceUnit: (found?.priceUnit || 'UNID') as ProductPriceUnit,
    };
  });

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
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  // Unified draft state across all tabs (Dados Gerais, Tabela de Preços, Recorrência)
  const [draftCompany, setDraftCompany] = useState<Company>(company);
  const [cpfNotInformed, setCpfNotInformed] = useState<boolean>(
    company.type === 'PF' && !(company.cpf || '').trim()
  );
  const [morningRules, setMorningRules] = useState<EditableRule[]>(() =>
    normalizeRulesForPeriod(company.recurringOrders, 'morning')
  );
  const [afternoonRules, setAfternoonRules] = useState<EditableRule[]>(() =>
    normalizeRulesForPeriod(company.recurringOrders, 'afternoon')
  );

  // Re-sync draft whenever the persisted company changes (switching client or after save)
  useEffect(() => {
    setDraftCompany(company);
    setCpfNotInformed(company.type === 'PF' && !(company.cpf || '').trim());
    setMorningRules(normalizeRulesForPeriod(company.recurringOrders, 'morning'));
    setAfternoonRules(normalizeRulesForPeriod(company.recurringOrders, 'afternoon'));
    setValidationError(null);
  }, [company]);

  useEffect(() => {
    if (!draftCompany.orderScheduling && activeTab === 'recorrencia') {
      setActiveTab('dadosGerais');
    }
  }, [draftCompany.orderScheduling, activeTab]);

  // Per-tab dirty detection
  const isGeneralDirty = useMemo(() => {
    const draftCpf = cpfNotInformed ? '' : draftCompany.cpf;
    return (
      draftCompany.type !== company.type ||
      normalizeStr(draftCompany.name) !== normalizeStr(company.name) ||
      normalizeStr(draftCompany.cnpj) !== normalizeStr(company.cnpj) ||
      normalizeStr(draftCpf) !== normalizeStr(company.cpf) ||
      normalizeStr(draftCompany.inscricaoEstadual) !== normalizeStr(company.inscricaoEstadual) ||
      normalizeStr(draftCompany.phone) !== normalizeStr(company.phone) ||
      normalizeStr(draftCompany.cep) !== normalizeStr(company.cep) ||
      normalizeStr(draftCompany.address) !== normalizeStr(company.address) ||
      normalizeStr(draftCompany.number) !== normalizeStr(company.number) ||
      normalizeStr(draftCompany.bairro) !== normalizeStr(company.bairro) ||
      normalizeStr(draftCompany.municipio) !== normalizeStr(company.municipio) ||
      normalizeStr(draftCompany.uf) !== normalizeStr(company.uf) ||
      !!draftCompany.orderScheduling !== !!company.orderScheduling ||
      !!draftCompany.isRouteCustomer !== !!company.isRouteCustomer ||
      !!draftCompany.emiteNF !== !!company.emiteNF ||
      !!draftCompany.doorSale !== !!company.doorSale
    );
  }, [draftCompany, company, cpfNotInformed]);

  const isPricesDirty = useMemo(() => {
    const currentSnap = normalizeProductSettingsSnapshot(draftCompany.productSettings, products);
    const savedSnap = normalizeProductSettingsSnapshot(company.productSettings, products);
    return JSON.stringify(currentSnap) !== JSON.stringify(savedSnap);
  }, [draftCompany.productSettings, company.productSettings, products]);

  const initialMorningRules = useMemo(
    () => normalizeRulesForPeriod(company.recurringOrders, 'morning'),
    [company.recurringOrders]
  );
  const initialAfternoonRules = useMemo(
    () => normalizeRulesForPeriod(company.recurringOrders, 'afternoon'),
    [company.recurringOrders]
  );

  const isRecurrenceDirty = useMemo(() => {
    return (
      JSON.stringify(morningRules) !== JSON.stringify(initialMorningRules) ||
      JSON.stringify(afternoonRules) !== JSON.stringify(initialAfternoonRules)
    );
  }, [morningRules, afternoonRules, initialMorningRules, initialAfternoonRules]);

  const hasUnsavedChanges = isGeneralDirty || isPricesDirty || isRecurrenceDirty;

  const modifiedTabsList = useMemo(() => {
    const list: string[] = [];
    if (isGeneralDirty) list.push('Dados Gerais');
    if (isPricesDirty) list.push('Tabela de Preços');
    if (isRecurrenceDirty) list.push('Recorrência');
    return list;
  }, [isGeneralDirty, isPricesDirty, isRecurrenceDirty]);

  // Products available for recurrence reflect live draft selections in Tabela de Preços!
  const availableProductsForRecurrence = useMemo(
    () =>
      products.filter((p) =>
        draftCompany.productSettings?.some((s) => s.productId === p.id && s.buys)
      ),
    [products, draftCompany.productSettings]
  );

  const handleDiscardAll = () => {
    setDraftCompany(company);
    setCpfNotInformed(company.type === 'PF' && !(company.cpf || '').trim());
    setMorningRules(normalizeRulesForPeriod(company.recurringOrders, 'morning'));
    setAfternoonRules(normalizeRulesForPeriod(company.recurringOrders, 'afternoon'));
    setValidationError(null);
  };

  const handleSaveAll = (): boolean => {
    setValidationError(null);

    if (!draftCompany.name.trim()) {
      setActiveTab('dadosGerais');
      setValidationError('Informe o Nome / Razão Social do cliente.');
      return false;
    }

    const cnpj = draftCompany.cnpj?.replace(/\D/g, '');
    const cpf = cpfNotInformed ? '' : draftCompany.cpf?.replace(/\D/g, '');

    const isDuplicate = existingCompanies.some((c) => {
      if (c.id === company.id) return false;
      if (draftCompany.type === 'PJ' && cnpj && c.cnpj?.replace(/\D/g, '') === cnpj) return true;
      if (
        draftCompany.type === 'PF' &&
        !cpfNotInformed &&
        cpf &&
        c.cpf?.replace(/\D/g, '') === cpf
      ) {
        return true;
      }
      return false;
    });

    if (isDuplicate) {
      setActiveTab('dadosGerais');
      setValidationError('Já existe um cliente cadastrado com este CPF/CNPJ.');
      return false;
    }

    if (draftCompany.type === 'PJ') {
      if (!validateCNPJ(draftCompany.cnpj || '')) {
        setActiveTab('dadosGerais');
        setValidationError('CNPJ inválido.');
        return false;
      }
    } else if (!cpfNotInformed) {
      if (!validateCPF(draftCompany.cpf || '')) {
        setActiveTab('dadosGerais');
        setValidationError('CPF inválido.');
        return false;
      }
    }

    const finalRecurringOrders = serializeEditableRules(morningRules, afternoonRules);
    const finalCompany: Company = {
      ...draftCompany,
      cpf: cpfNotInformed ? '' : draftCompany.cpf,
      productSettings: draftCompany.productSettings || [],
      recurringOrders: finalRecurringOrders,
    };

    onUpdate(finalCompany);
    if (isPricesDirty) {
      onUpdateProductSettings(company.id, finalCompany.productSettings || []);
    }

    setSuccessMessage('Todas as alterações do cliente foram salvas com sucesso.');
    return true;
  };

  const handleBackClick = () => {
    if (hasUnsavedChanges) {
      setShowLeaveConfirm(true);
      return;
    }
    onBack();
  };

  return (
    <div className="space-y-6 animate-fade-in pb-20">
      {/* Header + Underline Tabs */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={handleBackClick}
              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
              title="Voltar para clientes"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <Avatar src={draftCompany.logoUrl} name={draftCompany.name || company.name} size="md" />
            <div className="min-w-0">
              <h1 className="text-lg font-display font-semibold text-slate-900 truncate leading-tight">
                {draftCompany.name || company.name}
              </h1>
              <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5 truncate">
                {draftCompany.type === 'PF'
                  ? cpfNotInformed
                    ? 'Não informado'
                    : draftCompany.cpf || 'Não informado'
                  : draftCompany.cnpj || 'Sem CNPJ'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {onOpenMonthlyReport && (
              <Button
                variant="secondary"
                className="px-3.5 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={() => onOpenMonthlyReport(company.id)}
                title="Abrir fechamento mensal em PDF deste cliente"
              >
                <ArrowDownTrayIcon className="h-4 w-4" />
                Fechamento Mensal (PDF)
              </Button>
            )}
            {hasUnsavedChanges && (
              <Button
                type="button"
                variant="secondary"
                className="px-3.5 py-2 text-xs whitespace-nowrap shrink-0"
                onClick={handleDiscardAll}
              >
                Descartar
              </Button>
            )}
            <Button
              type="button"
              className="px-4 py-2 text-xs whitespace-nowrap shrink-0"
              onClick={handleSaveAll}
              disabled={!hasUnsavedChanges}
            >
              Salvar Alterações
            </Button>
          </div>
        </div>

        {/* Underline Tab Navigation */}
        <nav
          aria-label="Seções do cliente"
          className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto overflow-y-hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab('dadosGerais')}
            className={`inline-flex items-center gap-1.5 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'dadosGerais'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <span>Dados Gerais</span>
            {isGeneralDirty && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-orange-500"
                title="Alterações não salvas nesta aba"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preco')}
            className={`inline-flex items-center gap-1.5 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'preco'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <span>Tabela de Preços</span>
            {isPricesDirty && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-orange-500"
                title="Alterações não salvas nesta aba"
              />
            )}
          </button>
          {draftCompany.orderScheduling && (
            <button
              type="button"
              onClick={() => setActiveTab('recorrencia')}
              className={`inline-flex items-center gap-1.5 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                activeTab === 'recorrencia'
                  ? 'border-orange-600 text-orange-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              <span>Recorrência</span>
              {isRecurrenceDirty && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-orange-500"
                  title="Alterações não salvas nesta aba"
                />
              )}
            </button>
          )}
        </nav>
      </div>

      <SaveSuccessPopup
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      <SaveSuccessPopup
        variant="error"
        title="Verifique os dados"
        message={validationError}
        onClose={() => setValidationError(null)}
      />

      {/* Tab Content */}
      <div>
        {activeTab === 'dadosGerais' && (
          <GeneralDataTab
            formData={draftCompany}
            setFormData={setDraftCompany}
            cpfNotInformed={cpfNotInformed}
            setCpfNotInformed={setCpfNotInformed}
            validationError={validationError}
            setValidationError={setValidationError}
            onSubmitSave={handleSaveAll}
          />
        )}
        {activeTab === 'preco' && (
          <ProductSettingsTab
            settings={draftCompany.productSettings || []}
            allProducts={products}
            onChange={(updater) =>
              setDraftCompany((prev) => ({
                ...prev,
                productSettings: updater(prev.productSettings || []),
              }))
            }
          />
        )}
        {activeTab === 'recorrencia' && (
          <RecurringOrderConfigComponent
            companyName={draftCompany.name || company.name}
            availableProducts={availableProductsForRecurrence}
            morningRules={morningRules}
            afternoonRules={afternoonRules}
            onChangeMorningRules={setMorningRules}
            onChangeAfternoonRules={setAfternoonRules}
          />
        )}
      </div>

      {/* Unified Sticky Save Bar when there are pending changes across any tab */}
      {hasUnsavedChanges && (
        <div className="sticky bottom-4 z-20">
          <div className="bg-slate-900 text-white rounded-xl px-5 py-3.5 shadow-lg border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">
                Alterações não salvas
              </p>
              <p className="text-xs text-slate-300 truncate">
                Abas modificadas: {modifiedTabsList.join(', ')}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleDiscardAll}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Descartar tudo
              </button>
              <Button
                type="button"
                onClick={handleSaveAll}
                className="px-4 py-2 text-xs whitespace-nowrap"
              >
                Salvar Alterações
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Leave Confirmation Modal */}
      {showLeaveConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-display font-semibold text-slate-900">
                Alterações não salvas
              </h3>
              <p className="text-sm text-slate-600">
                Você modificou{' '}
                <span className="font-medium text-slate-900">
                  {modifiedTabsList.join(', ')}
                </span>
                . Deseja salvar tudo antes de voltar para a lista de clientes?
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="secondary"
                className="px-3.5 py-2 text-xs"
                onClick={() => setShowLeaveConfirm(false)}
              >
                Continuar editando
              </Button>
              <button
                type="button"
                onClick={() => {
                  setShowLeaveConfirm(false);
                  onBack();
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 border border-red-200 transition-colors cursor-pointer"
              >
                Sair sem salvar
              </button>
              <Button
                type="button"
                className="px-4 py-2 text-xs"
                onClick={() => {
                  const ok = handleSaveAll();
                  setShowLeaveConfirm(false);
                  if (ok) onBack();
                }}
              >
                Salvar e sair
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ProductSettingsTab = ({
  settings,
  allProducts,
  onChange,
}: {
  settings: CompanyProductSetting[];
  allProducts: Product[];
  onChange: (updater: (prev: CompanyProductSetting[]) => CompanyProductSetting[]) => void;
}) => {
  const getDefaultPriceUnit = (_productId: string): ProductPriceUnit => {
    return 'UNID';
  };

  const handleSettingChange = (
    productId: string,
    field: 'buys' | 'price' | 'priceUnit',
    value: boolean | number | ProductPriceUnit
  ) => {
    onChange((currentSettings) => {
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
    </Card>
  );
};

const GeneralDataTab = ({
  formData,
  setFormData,
  cpfNotInformed,
  setCpfNotInformed,
  validationError,
  setValidationError,
  onSubmitSave,
}: {
  formData: Company;
  setFormData: React.Dispatch<React.SetStateAction<Company>>;
  cpfNotInformed: boolean;
  setCpfNotInformed: React.Dispatch<React.SetStateAction<boolean>>;
  validationError: string | null;
  setValidationError: React.Dispatch<React.SetStateAction<string | null>>;
  onSubmitSave: () => boolean;
}) => {
  const [isLoadingCep, setIsLoadingCep] = useState(false);
  const [isConsultingCnpj, setIsConsultingCnpj] = useState(false);
  const [cnpjFeedback, setCnpjFeedback] = useState<string | null>(null);
  const [isCnpjValid, setIsCnpjValid] = useState<boolean | null>(null);
  const [isCpfValid, setIsCpfValid] = useState<boolean | null>(null);

  useEffect(() => {
    setIsCnpjValid(null);
    setIsCpfValid(null);
    setCnpjFeedback(null);
  }, [formData.id]);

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
    onSubmitSave();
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
      </form>
    </Card>
  );
};

export default CompanyDetailView;
