import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Company } from '../types';
import Input from './common/Input';
import Button from './common/Button';
import Avatar from './common/Avatar';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  TrashIcon,
  BuildingStorefrontIcon,
  PlusIcon,
  XMarkIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ChevronRightIcon,
} from './Icons';
import { maskCPF, maskCNPJ, maskPhone, maskCEP } from '../src/lib/masks';
import { validateCPF, validateCNPJ } from '../src/lib/validations';

const CompanyModal = ({
  onSave,
  onClose,
  existingCompanies,
}: {
  onSave: (company: Omit<Company, 'id' | 'orders'>) => void;
  onClose: () => void;
  existingCompanies: Company[];
}) => {
  const [formData, setFormData] = useState({
    name: '',
    type: 'PJ' as 'PF' | 'PJ',
    cnpj: '',
    cpf: '',
    address: '',
    number: '',
    bairro: '',
    cep: '',
    municipio: '',
    uf: '',
    phone: '',
    inscricaoEstadual: '',
    logoUrl: '',
    doorSale: false,
    orderScheduling: false,
    emiteNF: false,
    isRouteCustomer: false,
  });
  const [isLoadingCep, setIsLoadingCep] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isCnpjValid, setIsCnpjValid] = useState<boolean | null>(null);
  const [isCpfValid, setIsCpfValid] = useState<boolean | null>(null);
  const [cpfNotInformed, setCpfNotInformed] = useState(false);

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
    const cnpj = formData.cnpj.replace(/\D/g, '');
    if (cnpj.length !== 14) return;

    if (!validateCNPJ(cnpj)) {
      setIsCnpjValid(false);
      setValidationError('CNPJ inválido (dígitos verificadores incorretos).');
      return;
    }

    setIsValidating(true);
    setValidationError(null);
    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      if (response.ok) {
        const data = await response.json();
        setIsCnpjValid(true);
        if (!formData.name) {
          setFormData((prev) => ({
            ...prev,
            name: data.razao_social || data.nome_fantasia || prev.name,
            address: data.logradouro || prev.address,
            number: data.numero || prev.number,
            bairro: data.bairro || prev.bairro,
            cep: data.cep || prev.cep,
            municipio: data.municipio || prev.municipio,
            uf: data.uf || prev.uf,
          }));
        }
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
    if (cpfNotInformed) return;
    const cpf = formData.cpf.replace(/\D/g, '');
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
      const data = await response.json();
      if (!data.erro) {
        setFormData((prev) => ({
          ...prev,
          address: data.logradouro || '',
          bairro: data.bairro || '',
          municipio: data.localidade || '',
          uf: data.uf || '',
        }));
        setTimeout(() => {
          const numberInput = document.getElementsByName('number')[0] as HTMLInputElement;
          if (numberInput) numberInput.focus();
        }, 100);
      }
    } catch {
      // Silencioso para não bloquear preenchimento manual
    } finally {
      setIsLoadingCep(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cnpj = formData.cnpj.replace(/\D/g, '');
    const cpf = cpfNotInformed ? '' : formData.cpf.replace(/\D/g, '');

    const isDuplicate = existingCompanies.some((c) => {
      if (formData.type === 'PJ' && cnpj && c.cnpj?.replace(/\D/g, '') === cnpj) return true;
      if (formData.type === 'PF' && !cpfNotInformed && cpf && c.cpf?.replace(/\D/g, '') === cpf)
        return true;
      return false;
    });

    if (isDuplicate) {
      setValidationError('Cliente já cadastrado com este CPF/CNPJ.');
      return;
    }

    if (formData.type === 'PJ') {
      if (!validateCNPJ(cnpj)) {
        setValidationError('CNPJ inválido.');
        return;
      }
    } else if (!cpfNotInformed) {
      if (!validateCPF(cpf)) {
        setValidationError('CPF inválido.');
        return;
      }
    }

    onSave({ ...formData, cpf: cpfNotInformed ? '' : formData.cpf });
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[90dvh]">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-display font-semibold text-slate-900 truncate">
              Novo Cliente
            </h3>
            <p className="text-xs text-slate-500 truncate">
              {formData.type === 'PJ'
                ? 'Preencha os dados fiscais, endereço e modalidades de atendimento'
                : 'Preencha os dados pessoais, endereço e modalidades de atendimento'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Underline Tabs: PJ / PF */}
        <nav
          aria-label="Tipo de cadastro"
          className="shrink-0 px-4 sm:px-6 flex items-center gap-6 border-b border-slate-200"
        >
          <button
            type="button"
            onClick={() => {
              setValidationError(null);
              setIsCpfValid(null);
              setCpfNotInformed(false);
              setFormData((prev) => ({ ...prev, type: 'PJ', cpf: '' }));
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

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 space-y-3.5">
            {formData.type === 'PJ' ? (
              <>
                {/* PJ Linha 1: CNPJ + Consultar CNPJ */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-8 relative">
                    <Input
                      label="CNPJ"
                      name="cnpj"
                      placeholder="00.000.000/0001-00"
                      value={formData.cnpj}
                      onChange={handleChange}
                      onBlur={handleCnpjBlur}
                      required
                      className={`font-mono tabular-nums pr-9 ${
                        isCnpjValid === false
                          ? 'border-red-500'
                          : isCnpjValid === true
                          ? 'border-emerald-500'
                          : ''
                      }`}
                    />
                    {isValidating && (
                      <div className="absolute right-3 top-[34px]">
                        <div className="animate-spin h-4 w-4 border-2 border-orange-600 border-t-transparent rounded-full" />
                      </div>
                    )}
                    {isCnpjValid === true && !isValidating && (
                      <CheckCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-emerald-600" />
                    )}
                    {isCnpjValid === false && !isValidating && (
                      <ExclamationCircleIcon className="absolute right-3 top-[34px] h-4 w-4 text-red-600" />
                    )}
                  </div>
                  <div className="sm:col-span-4">
                    <button
                      type="button"
                      onClick={handleCnpjBlur}
                      disabled={isValidating}
                      className="w-full h-[42px] px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      {isValidating ? 'Consultando...' : 'Consultar CNPJ'}
                    </button>
                  </div>
                </div>

                {/* PJ Linha 2: Nome / Razão Social + IE */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Nome / Razão Social"
                    name="name"
                    placeholder="Ex: Padaria Doce Pão"
                    value={formData.name}
                    onChange={handleChange}
                    required
                  />
                  <Input
                    label="Inscrição Estadual (IE)"
                    name="inscricaoEstadual"
                    value={formData.inscricaoEstadual}
                    onChange={handleChange}
                    placeholder="Isento ou número da IE"
                    className="font-mono tabular-nums"
                  />
                </div>

                {/* PJ Linha 3: Telefone + CEP */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Telefone"
                    name="phone"
                    placeholder="(11) 99999-9999"
                    value={formData.phone}
                    onChange={handleChange}
                    className="font-mono tabular-nums"
                    required
                  />
                  <Input
                    label={isLoadingCep ? 'CEP (buscando...)' : 'CEP'}
                    name="cep"
                    placeholder="00000-000"
                    value={formData.cep}
                    onChange={handleChange}
                    onBlur={handleCepBlur}
                    className="font-mono tabular-nums"
                    required
                  />
                </div>
              </>
            ) : (
              <>
                {/* PF Linha 1: Nome Completo + CPF */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-7">
                    <Input
                      label="Nome Completo"
                      name="name"
                      placeholder="Ex: João da Silva"
                      value={formData.name}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  <div className="sm:col-span-5 relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="pf-cpf-new" className="block text-xs font-medium text-slate-600">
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
                      id="pf-cpf-new"
                      type="text"
                      name="cpf"
                      placeholder={cpfNotInformed ? 'Não informado' : '000.000.000-00'}
                      value={cpfNotInformed ? '' : formData.cpf}
                      onChange={handleChange}
                      onBlur={handleCpfBlur}
                      required={!cpfNotInformed}
                      disabled={cpfNotInformed}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Telefone"
                    name="phone"
                    placeholder="(11) 99999-9999"
                    value={formData.phone}
                    onChange={handleChange}
                    className="font-mono tabular-nums"
                    required
                  />
                  <Input
                    label={isLoadingCep ? 'CEP (buscando...)' : 'CEP'}
                    name="cep"
                    placeholder="00000-000"
                    value={formData.cep}
                    onChange={handleChange}
                    onBlur={handleCepBlur}
                    className="font-mono tabular-nums"
                    required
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

            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-8 sm:col-span-9">
                <Input
                  label={isLoadingCep ? 'Buscando endereço...' : 'Logradouro'}
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  required
                  disabled={isLoadingCep}
                />
              </div>
              <div className="col-span-4 sm:col-span-3">
                <Input
                  label="Número"
                  name="number"
                  value={formData.number}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-12 sm:col-span-5">
                <Input
                  label="Bairro"
                  name="bairro"
                  value={formData.bairro}
                  onChange={handleChange}
                  required
                  disabled={isLoadingCep}
                />
              </div>
              <div className="col-span-8 sm:col-span-5">
                <Input
                  label="Município"
                  name="municipio"
                  value={formData.municipio}
                  onChange={handleChange}
                  required
                  disabled={isLoadingCep}
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input
                  label="UF"
                  name="uf"
                  value={formData.uf}
                  onChange={handleChange}
                  required
                  disabled={isLoadingCep}
                />
              </div>
            </div>

            {/* Modalidades */}
            <div className="pt-2 border-t border-slate-100">
              <span className="block text-xs font-medium text-slate-600 mb-2">
                Modalidades de Operação
              </span>
              <div
                className={`grid gap-2.5 ${
                  formData.type === 'PJ' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
                }`}
              >
                <label
                  className={`flex items-center gap-2 text-xs font-medium select-none ${
                    formData.doorSale
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-700 cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    name="orderScheduling"
                    checked={formData.orderScheduling}
                    onChange={handleChange}
                    disabled={formData.doorSale}
                    className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:opacity-40 shrink-0"
                  />
                  <span>Usa Programação</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    name="isRouteCustomer"
                    checked={formData.isRouteCustomer}
                    onChange={handleChange}
                    className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer shrink-0"
                  />
                  <span>Cliente de Rota</span>
                </label>

                {formData.type === 'PJ' && (
                  <label
                    title={
                      !formData.inscricaoEstadual
                        ? 'Preencha a Inscrição Estadual para habilitar'
                        : undefined
                    }
                    className={`flex items-center gap-2 text-xs font-medium select-none ${
                      !formData.inscricaoEstadual
                        ? 'text-slate-400 cursor-not-allowed'
                        : 'text-slate-700 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      name="emiteNF"
                      checked={formData.emiteNF}
                      onChange={handleChange}
                      disabled={!formData.inscricaoEstadual}
                      className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer disabled:opacity-40 shrink-0"
                    />
                    <span>Emite NF-e</span>
                  </label>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    name="doorSale"
                    checked={formData.doorSale}
                    onChange={handleChange}
                    className="h-4 w-4 rounded border-slate-300 accent-orange-600 text-orange-600 focus:ring-orange-500 cursor-pointer shrink-0"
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
          </div>

          <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-slate-100 bg-slate-50/70 flex flex-col-reverse sm:flex-row justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={onClose} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button type="submit" className="w-full sm:w-auto">
              Cadastrar Cliente
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface CompanyManagementProps {
  companies: Company[];
  onAdd: (company: Omit<Company, 'id' | 'orders'>) => void;
  onUpdate: (company: Company) => void;
  onDelete: (companyId: string) => void;
  onViewCompany: (companyId: string) => void;
}

const CompanyManagement: React.FC<CompanyManagementProps> = ({
  companies,
  onAdd,
  onDelete,
  onViewCompany,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<'Todos' | 'PF' | 'PJ'>('Todos');

  const handleSave = (companyData: Omit<Company, 'id' | 'orders'>) => {
    onAdd(companyData);
    setIsAddModalOpen(false);
    setSuccessMessage('Cliente cadastrado com sucesso.');
  };

  const normalizeSearchText = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const normalizedSearch = normalizeSearchText(searchTerm.trim());
  const searchDigits = searchTerm.replace(/\D/g, '');

  const filteredCompanies = companies.filter((company) => {
    const matchesSearch =
      !normalizedSearch ||
      normalizeSearchText(company.name).includes(normalizedSearch) ||
      (company.cnpj &&
        (company.cnpj.includes(searchTerm.trim()) ||
          (searchDigits.length > 0 && company.cnpj.replace(/\D/g, '').includes(searchDigits)))) ||
      (company.cpf &&
        (company.cpf.includes(searchTerm.trim()) ||
          (searchDigits.length > 0 && company.cpf.replace(/\D/g, '').includes(searchDigits)))) ||
      (company.phone &&
        (company.phone.includes(searchTerm.trim()) ||
          (searchDigits.length > 0 && company.phone.replace(/\D/g, '').includes(searchDigits))));

    const matchesFilter = filter === 'Todos' || company.type === filter;
    return matchesSearch && matchesFilter;
  });

  const getCapabilitiesText = (company: Company) => {
    const parts: string[] = [company.type || 'PJ'];
    if (company.doorSale) parts.push('Venda na Porta');
    if (company.orderScheduling) parts.push('Recorrência');
    if (company.isRouteCustomer) parts.push('Rota');
    if (company.emiteNF) parts.push('NF-e');
    return parts.join(' · ');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toolbar + Underline Tabs */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nome, CPF, CNPJ ou telefone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            )}
          </div>

          <Button onClick={() => setIsAddModalOpen(true)} className="w-full sm:w-auto justify-center shrink-0">
            <PlusIcon className="h-4 w-4" />
            Novo Cliente
          </Button>
        </div>

        <nav
          aria-label="Filtrar tipo de cliente"
          className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto overflow-y-hidden"
        >
          {(
            [
              { id: 'Todos', label: 'Todos' },
              { id: 'PJ', label: 'Pessoa Jurídica (PJ)' },
              { id: 'PF', label: 'Pessoa Física (PF)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'border-orange-600 text-orange-600 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <SaveSuccessPopup
        message={successMessage}
        onClose={() => setSuccessMessage(null)}
      />

      {/* Client Table / List */}
      {filteredCompanies.length > 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filteredCompanies.map((company) => (
              <div
                key={company.id}
                onClick={() => onViewCompany(company.id)}
                className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <Avatar src={company.logoUrl} name={company.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {company.name}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      <span>{getCapabilitiesText(company)}</span>
                      {company.phone && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="font-mono tabular-nums">{company.phone}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="hidden md:block text-right shrink-0">
                  <p className="text-xs font-mono tabular-nums text-slate-600">
                    {company.type === 'PF' ? company.cpf || 'Não informado' : company.cnpj || '—'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {company.municipio ? `${company.municipio}${company.uf ? `/${company.uf}` : ''}` : 'Detalhes e preços'}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(company.id);
                    }}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    title="Excluir cliente"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                  <ChevronRightIcon className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : companies.length > 0 ? (
        <div className="text-center py-14 bg-white rounded-xl border border-dashed border-slate-200">
          <MagnifyingGlassIcon className="mx-auto h-8 w-8 text-slate-300 mb-2" />
          <p className="text-sm font-medium text-slate-600">
            Nenhum cliente encontrado para os filtros atuais
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setFilter('Todos');
            }}
            className="mt-2 text-xs font-medium text-orange-600 hover:text-orange-700 cursor-pointer"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-200">
          <BuildingStorefrontIcon className="mx-auto h-9 w-9 text-slate-300 mb-3" />
          <h3 className="text-sm font-semibold text-slate-900">Nenhum cliente cadastrado</h3>
          <p className="mt-1 text-xs text-slate-500">
            Cadastre seus clientes PF e PJ para definir tabelas de preços e recorrências.
          </p>
          <div className="mt-4">
            <Button onClick={() => setIsAddModalOpen(true)}>
              <PlusIcon className="h-4 w-4" />
              Cadastrar Primeiro Cliente
            </Button>
          </div>
        </div>
      )}

      {isAddModalOpen && (
        <CompanyModal
          onSave={handleSave}
          onClose={() => setIsAddModalOpen(false)}
          existingCompanies={companies}
        />
      )}
    </div>
  );
};

export default CompanyManagement;
