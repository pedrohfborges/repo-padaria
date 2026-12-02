import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Company } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import Input from './common/Input';
import Avatar from './common/Avatar';
import { maskCEP, maskCNPJ, maskCPF, maskPhone } from '../src/lib/masks';
import {
  PlusIcon,
  MagnifyingGlassIcon,
  TrashIcon,
  ChevronRightIcon,
  XMarkIcon,
} from './Icons';

interface CompanyProfileProps {
  companies: Company[];
  onSelectCompany: (companyId: string) => void;
  onAddCompany: (company: Omit<Company, 'id' | 'orders'>) => void;
  onDeleteCompany: (companyId: string) => void;
}

const CompanyProfile: React.FC<CompanyProfileProps> = ({
  companies,
  onSelectCompany,
  onAddCompany,
  onDeleteCompany,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'PJ' | 'PF' | 'ROUTE' | 'NFE'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');

  const [type, setType] = useState<'PJ' | 'PF'>('PJ');
  const [name, setName] = useState('');
  const [doc, setDoc] = useState('');
  const [inscricaoEstadual, setInscricaoEstadual] = useState('');
  const [phone, setPhone] = useState('');
  const [cep, setCep] = useState('');
  const [address, setAddress] = useState('');
  const [number, setNumber] = useState('');
  const [bairro, setBairro] = useState('');
  const [municipio, setMunicipio] = useState('');
  const [uf, setUf] = useState('');
  const [emiteNF, setEmiteNF] = useState(true);
  const [isRouteCustomer, setIsRouteCustomer] = useState(false);
  const [doorSale, setDoorSale] = useState(false);
  const [orderScheduling, setOrderScheduling] = useState(true);

  const resetForm = () => {
    setType('PJ');
    setName('');
    setDoc('');
    setInscricaoEstadual('');
    setPhone('');
    setCep('');
    setAddress('');
    setNumber('');
    setBairro('');
    setMunicipio('');
    setUf('');
    setEmiteNF(true);
    setIsRouteCustomer(false);
    setDoorSale(false);
    setOrderScheduling(true);
    setLookupError('');
  };

  const handleLookupCNPJ = async () => {
    const clean = doc.replace(/\D/g, '');
    if (clean.length !== 14) {
      setLookupError('Informe os 14 dígitos do CNPJ.');
      return;
    }
    setIsLookingUp(true);
    setLookupError('');
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${clean}`);
      if (!res.ok) throw new Error('CNPJ não encontrado');
      const data = await res.json();
      setName(data.nome_fantasia || data.razao_social || name);
      if (data.cep) setCep(maskCEP(String(data.cep)));
      if (data.logradouro) setAddress(data.logradouro);
      if (data.numero) setNumber(data.numero);
      if (data.bairro) setBairro(data.bairro);
      if (data.municipio) setMunicipio(data.municipio);
      if (data.uf) setUf(data.uf);
      if (data.ddd_telefone_1) setPhone(maskPhone(data.ddd_telefone_1));
    } catch {
      setLookupError('Não foi possível consultar o CNPJ automaticamente.');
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
        setAddress(data.logradouro || address);
        setBairro(data.bairro || bairro);
        setMunicipio(data.localidade || municipio);
        setUf(data.uf || uf);
      }
    } catch {
      // ignore offline error
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAddCompany({
      name: name.trim(),
      type,
      cnpj: type === 'PJ' ? doc : undefined,
      cpf: type === 'PF' ? doc : undefined,
      inscricaoEstadual: inscricaoEstadual.trim() || undefined,
      phone,
      cep,
      address: address || 'Rua Principal',
      number: number || 'S/N',
      bairro: bairro || 'Centro',
      municipio: municipio || 'Belo Horizonte',
      uf: uf || 'MG',
      logoUrl: '',
      emiteNF,
      isRouteCustomer,
      doorSale,
      orderScheduling,
      productSettings: [],
      recurringOrders: [],
    });

    setIsModalOpen(false);
    resetForm();
  };

  const filteredCompanies = companies.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.cnpj || '').includes(searchTerm) ||
      (c.cpf || '').includes(searchTerm);
    if (!matchesSearch) return false;
    if (filterType === 'PJ') return c.type === 'PJ';
    if (filterType === 'PF') return c.type === 'PF';
    if (filterType === 'ROUTE') return Boolean(c.isRouteCustomer);
    if (filterType === 'NFE') return Boolean(c.emiteNF);
    return true;
  });

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Clientes e Empresas</h2>
          <p className="text-sm text-slate-500">
            Gerencie cadastros, tabela de preços por unidade/kg, rota e recorrência.
          </p>
        </div>
        <Button
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
        >
          <PlusIcon className="h-4 w-4" />
          Novo Cliente
        </Button>
      </div>

      <Card className="p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div className="relative w-full md:max-w-xs">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por nome, CNPJ ou CPF..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'PJ', label: 'Pessoa Jurídica' },
                { id: 'PF', label: 'Pessoa Física' },
                { id: 'ROUTE', label: 'Entrega em Rota' },
                { id: 'NFE', label: 'Emite NF-e' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  filterType === tab.id
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {filteredCompanies.length > 0 ? (
            filteredCompanies.map((company) => {
              const activeProductsCount =
                company.productSettings?.filter((s) => s.buys && s.price > 0).length || 0;
              return (
                <div
                  key={company.id}
                  onClick={() => onSelectCompany(company.id)}
                  className="p-4 bg-white hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar src={company.logoUrl} name={company.name} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {company.name}
                        </p>
                        <span className="text-[11px] font-medium text-slate-500">
                          {company.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="font-mono">
                          {company.type === 'PJ' ? company.cnpj : company.cpf}
                        </span>
                        {company.phone ? ` · ${company.phone}` : ''}
                        {company.municipio ? ` · ${company.municipio}/${company.uf || ''}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {activeProductsCount} produto(s) com preço
                        {company.isRouteCustomer ? ' · Rota' : ''}
                        {company.emiteNF ? ' · NF-e' : ''}
                        {company.doorSale ? ' · Porta' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCompany(company.id);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Excluir cliente"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                    <ChevronRightIcon className="h-4 w-4 text-slate-400" />
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-10 text-center text-sm text-slate-400 bg-white">
              Nenhum cliente encontrado para o filtro selecionado.
            </div>
          )}
        </div>
      </Card>

      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">Novo Cliente</h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-6 overflow-y-auto space-y-4">
                <div className="flex gap-2">
                  {(['PJ', 'PF'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setType(t);
                        setDoc('');
                        setLookupError('');
                      }}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                        type === t
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {t === 'PJ' ? 'Pessoa Jurídica (CNPJ)' : 'Pessoa Física (CPF)'}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <Input
                      label={type === 'PJ' ? 'CNPJ' : 'CPF'}
                      value={doc}
                      onChange={(e) =>
                        setDoc(
                          type === 'PJ'
                            ? maskCNPJ(e.target.value)
                            : maskCPF(e.target.value)
                        )
                      }
                      placeholder={type === 'PJ' ? '00.000.000/0001-00' : '000.000.000-00'}
                      required
                    />
                  </div>
                  {type === 'PJ' && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleLookupCNPJ}
                      disabled={isLookingUp}
                    >
                      {isLookingUp ? 'Consultando...' : 'Buscar CNPJ'}
                    </Button>
                  )}
                </div>

                {lookupError && (
                  <p className="text-xs text-red-600">{lookupError}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label={type === 'PJ' ? 'Nome Fantasia / Razão Social' : 'Nome Completo'}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                  <Input
                    label="Inscrição Estadual (opcional)"
                    value={inscricaoEstadual}
                    onChange={(e) => setInscricaoEstadual(e.target.value)}
                    placeholder="Somente números"
                  />
                  <Input
                    label="Telefone / WhatsApp"
                    value={phone}
                    onChange={(e) => setPhone(maskPhone(e.target.value))}
                    placeholder="(31)99999-9999"
                  />
                  <Input
                    label="CEP"
                    value={cep}
                    onChange={(e) => {
                      const masked = maskCEP(e.target.value);
                      setCep(masked);
                      handleLookupCEP(masked);
                    }}
                    placeholder="00000-000"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-3">
                    <Input
                      label="Logradouro"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                    />
                  </div>
                  <Input
                    label="Número"
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Bairro"
                    value={bairro}
                    onChange={(e) => setBairro(e.target.value)}
                  />
                  <Input
                    label="Município"
                    value={municipio}
                    onChange={(e) => setMunicipio(e.target.value)}
                  />
                  <Input
                    label="UF"
                    value={uf}
                    onChange={(e) => setUf(e.target.value.toUpperCase())}
                    maxLength={2}
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={orderScheduling}
                      onChange={(e) => setOrderScheduling(e.target.checked)}
                      className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                    />
                    Usa Programação
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRouteCustomer}
                      onChange={(e) => setIsRouteCustomer(e.target.checked)}
                      className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                    />
                    Cliente de Rota
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={emiteNF}
                      onChange={(e) => setEmiteNF(e.target.checked)}
                      className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                    />
                    Emite NF-e
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={doorSale}
                      onChange={(e) => setDoorSale(e.target.checked)}
                      className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                    />
                    Venda na Porta
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit">Cadastrar Cliente</Button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default CompanyProfile;
