import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { User, SystemSettings } from '../types';
import Button from './common/Button';
import Input from './common/Input';
import Select from './common/Select';
import Avatar from './common/Avatar';
import SaveSuccessPopup from './common/SaveSuccessPopup';
import {
  XMarkIcon,
  UsersIcon,
  BuildingStorefrontIcon,
  UserPlusIcon,
  TrashIcon,
  PlusIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from './Icons';
import { maskCNPJ, maskPhone, maskCEP } from '../src/lib/masks';
import { validateCNPJ } from '../src/lib/validations';

interface ProfileSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SystemSettings;
  onUpdateSettings: (settings: SystemSettings) => void;
  users: User[];
  onAddUser: (user: Omit<User, 'id' | 'createdAt'>) => void;
  onDeleteUser: (userId: string) => void;
}

const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  users,
  onAddUser,
  onDeleteUser,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'users'>('profile');
  const [localSettings, setLocalSettings] = useState<SystemSettings>(settings);
  const [newUser, setNewUser] = useState({ name: '', email: '', role: 'user' as 'admin' | 'user' });
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConsultingCnpj, setIsConsultingCnpj] = useState(false);
  const [isCnpjValid, setIsCnpjValid] = useState<boolean | null>(null);
  const [cnpjFeedback, setCnpjFeedback] = useState<string | null>(null);
  const [isLoadingCep, setIsLoadingCep] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLocalSettings(settings);
      const digits = (settings.cnpj || '').replace(/\D/g, '');
      setIsCnpjValid(digits.length === 14 ? validateCNPJ(digits) : null);
    }
  }, [isOpen, settings]);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setSuccessMessage(null);
      setCnpjFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
  };

  const handleCnpjChange = (value: string) => {
    const masked = maskCNPJ(value);
    const digits = masked.replace(/\D/g, '');
    setErrorMessage(null);
    setCnpjFeedback(null);
    setIsCnpjValid(digits.length === 14 ? validateCNPJ(digits) : null);
    setLocalSettings((prev) => ({ ...prev, cnpj: masked }));
  };

  const handleConsultCnpj = async () => {
    const cnpj = (localSettings.cnpj || '').replace(/\D/g, '');
    if (cnpj.length !== 14) {
      setIsCnpjValid(false);
      setErrorMessage('Informe um CNPJ completo com 14 dígitos para consultar.');
      return;
    }

    if (!validateCNPJ(cnpj)) {
      setIsCnpjValid(false);
      setErrorMessage('CNPJ inválido. Verifique os dígitos informados.');
      return;
    }

    setIsConsultingCnpj(true);
    setErrorMessage(null);
    setCnpjFeedback(null);
    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      if (response.ok) {
        const data = await response.json();
        setIsCnpjValid(true);
        setLocalSettings((prev) => ({
          ...prev,
          companyName: data.razao_social || data.nome_fantasia || prev.companyName,
          address: data.logradouro || prev.address,
          number: data.numero || prev.number,
          bairro: data.bairro || prev.bairro,
          cep: data.cep ? maskCEP(String(data.cep)) : prev.cep,
          municipio: data.municipio || prev.municipio,
          uf: data.uf || prev.uf,
          phone: data.ddd_telefone_1 ? maskPhone(String(data.ddd_telefone_1)) : prev.phone,
          email: data.email || prev.email,
        }));
        setCnpjFeedback(
          'Dados preenchidos pela Receita Federal. A Inscrição Estadual (IE) deve ser informada manualmente para emissão de NF-e.'
        );
      } else {
        setIsCnpjValid(false);
        setErrorMessage('CNPJ não encontrado na base da Receita Federal.');
      }
    } catch {
      setErrorMessage('Não foi possível consultar a Receita Federal no momento.');
    } finally {
      setIsConsultingCnpj(false);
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
        setLocalSettings((prev) => ({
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

  const handleSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!localSettings.companyName.trim()) {
      setErrorMessage('Informe o Nome / Razão Social da empresa.');
      return;
    }

    if (!validateCNPJ(localSettings.cnpj || '')) {
      setIsCnpjValid(false);
      setErrorMessage('CNPJ inválido. Informe um CNPJ válido para a empresa emitente.');
      return;
    }

    setIsCnpjValid(true);
    onUpdateSettings({
      ...localSettings,
      uf: localSettings.uf ? localSettings.uf.toUpperCase().slice(0, 2) : localSettings.uf,
    });
    showSuccess('Configurações da empresa salvas com sucesso.');
    setErrorMessage(null);
  };

  const handleAddUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.name || !newUser.email) return;
    onAddUser(newUser);
    setNewUser({ name: '', email: '', role: 'user' });
    showSuccess('Usuário criado com sucesso.');
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-orange-50 text-orange-600">
              <BuildingStorefrontIcon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-display font-semibold text-slate-900">
                Configurações do Sistema
              </h3>
              <p className="text-xs text-slate-500">
                Dados da empresa emitente e gestão de usuários
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Underline Tabs */}
        <nav
          aria-label="Seções de configurações"
          className="px-6 pt-3 flex items-center gap-6 border-b border-slate-200 overflow-x-auto overflow-y-hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <BuildingStorefrontIcon className="h-4 w-4" />
            <span>Perfil da Empresa</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 -mb-px transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'border-orange-600 text-orange-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <UsersIcon className="h-4 w-4" />
            <span>Gestão de Contas</span>
          </button>
        </nav>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <SaveSuccessPopup
            message={successMessage}
            onClose={() => setSuccessMessage(null)}
          />

          <SaveSuccessPopup
            variant="error"
            title="Verifique os dados"
            message={errorMessage}
            onClose={() => setErrorMessage(null)}
          />

          {cnpjFeedback && !errorMessage && (
            <div className="mb-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs font-medium text-emerald-700">
              <CheckCircleIcon className="h-4 w-4 shrink-0" />
              <span>{cnpjFeedback}</span>
            </div>
          )}

          {activeTab === 'profile' ? (
            <form onSubmit={handleSettingsSubmit} className="space-y-4">
              {/* Linha 1: CNPJ + Consultar CNPJ */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-8 relative">
                  <Input
                    label="CNPJ"
                    value={localSettings.cnpj}
                    onChange={(e) => handleCnpjChange(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className={`font-mono tabular-nums pr-9 ${
                      isCnpjValid === false
                        ? 'border-red-500'
                        : isCnpjValid === true
                        ? 'border-emerald-500'
                        : ''
                    }`}
                    required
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

              {/* Linha 2: Nome / Razão Social + Inscrição Estadual (IE) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Nome / Razão Social"
                  value={localSettings.companyName}
                  onChange={(e) =>
                    setLocalSettings({ ...localSettings, companyName: e.target.value })
                  }
                  required
                />
                <div>
                  <Input
                    label="Inscrição Estadual (IE)"
                    value={localSettings.ie || ''}
                    onChange={(e) => setLocalSettings({ ...localSettings, ie: e.target.value })}
                    placeholder="Somente números da IE"
                    className="font-mono tabular-nums"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Obrigatória para emitir NF-e (não retorna na consulta do CNPJ).
                  </p>
                </div>
              </div>

              {/* Linha 3: Regime Tributário + E-mail */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  label="Regime Tributário (CRT)"
                  value={localSettings.crt || '1'}
                  onChange={(e) => setLocalSettings({ ...localSettings, crt: e.target.value })}
                >
                  <option value="1">Simples Nacional</option>
                  <option value="2">Simples Nacional - Excesso</option>
                  <option value="3">Regime Normal</option>
                </Select>
                <Input
                  label="E-mail de Contato"
                  type="email"
                  value={localSettings.email}
                  onChange={(e) => setLocalSettings({ ...localSettings, email: e.target.value })}
                  required
                />
              </div>

              {/* Linha 4: Telefone + CEP */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Telefone"
                  value={localSettings.phone}
                  onChange={(e) =>
                    setLocalSettings({ ...localSettings, phone: maskPhone(e.target.value) })
                  }
                  placeholder="(00) 00000-0000"
                  className="font-mono tabular-nums"
                  required
                />
                <Input
                  label={isLoadingCep ? 'CEP (buscando...)' : 'CEP'}
                  value={localSettings.cep || ''}
                  onChange={(e) =>
                    setLocalSettings({ ...localSettings, cep: maskCEP(e.target.value) })
                  }
                  onBlur={handleCepBlur}
                  placeholder="00000-000"
                  className="font-mono tabular-nums"
                />
              </div>

              {/* Linha 5: Logradouro + Número */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-9">
                  <Input
                    label="Logradouro"
                    value={localSettings.address}
                    onChange={(e) =>
                      setLocalSettings({ ...localSettings, address: e.target.value })
                    }
                    placeholder="Rua, Avenida..."
                    required
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Número"
                    value={localSettings.number || ''}
                    onChange={(e) =>
                      setLocalSettings({ ...localSettings, number: e.target.value })
                    }
                    placeholder="S/N"
                  />
                </div>
              </div>

              {/* Linha 6: Bairro + Município + UF */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-5">
                  <Input
                    label="Bairro"
                    value={localSettings.bairro || ''}
                    onChange={(e) =>
                      setLocalSettings({ ...localSettings, bairro: e.target.value })
                    }
                  />
                </div>
                <div className="sm:col-span-5">
                  <Input
                    label="Município"
                    value={localSettings.municipio || ''}
                    onChange={(e) =>
                      setLocalSettings({ ...localSettings, municipio: e.target.value })
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="UF"
                    value={localSettings.uf || ''}
                    onChange={(e) =>
                      setLocalSettings({
                        ...localSettings,
                        uf: e.target.value.toUpperCase().slice(0, 2),
                      })
                    }
                    placeholder="MG"
                    maxLength={2}
                  />
                </div>
              </div>

              {/* Linha 7: Logotipo */}
              <div className="flex items-end gap-4">
                <div className="flex-1">
                  <Input
                    label="URL do Logotipo"
                    value={localSettings.logoUrl}
                    onChange={(e) =>
                      setLocalSettings({ ...localSettings, logoUrl: e.target.value })
                    }
                  />
                </div>
                <Avatar
                  src={localSettings.logoUrl}
                  name={localSettings.companyName || 'Engenho do Pão'}
                  size="lg"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit">Salvar Alterações</Button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                <h4 className="text-xs font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <UserPlusIcon className="h-4 w-4 text-orange-600" />
                  Nova Conta de Acesso
                </h4>
                <form
                  onSubmit={handleAddUserSubmit}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                >
                  <div className="md:col-span-4">
                    <Input
                      label="Nome"
                      value={newUser.name}
                      onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="md:col-span-4">
                    <Input
                      label="E-mail"
                      type="email"
                      value={newUser.email}
                      onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="md:col-span-3">
                    <Select
                      label="Perfil"
                      value={newUser.role}
                      onChange={(e) =>
                        setNewUser({ ...newUser, role: e.target.value as 'admin' | 'user' })
                      }
                    >
                      <option value="user">Usuário</option>
                      <option value="admin">Administrador</option>
                    </Select>
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <Button type="submit" className="w-full px-3 py-2.5" title="Adicionar conta">
                      <PlusIcon className="h-4 w-4" />
                    </Button>
                  </div>
                </form>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  Contas Ativas ({users.length})
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {users.map((user) => (
                    <div
                      key={user.id}
                      className="px-4 py-3 bg-white flex justify-between items-center hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={user.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {user.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {user.email}
                            <span aria-hidden="true" className="mx-1.5">
                              ·
                            </span>
                            <span>{user.role === 'admin' ? 'Administrador' : 'Operador'}</span>
                          </p>
                        </div>
                      </div>
                      {user.email !== 'admin@engenhodopao.com' && (
                        <button
                          type="button"
                          onClick={() => onDeleteUser(user.id)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Excluir conta"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ProfileSettingsModal;
