import React, { useState, useEffect } from 'react';
import { User, SystemSettings } from '../types';
import Button from './common/Button';
import Input from './common/Input';
import Select from './common/Select';
import Avatar from './common/Avatar';
import {
  XMarkIcon,
  UsersIcon,
  BuildingStorefrontIcon,
  UserPlusIcon,
  TrashIcon,
  CheckCircleIcon,
  PlusIcon,
  ExclamationCircleIcon,
} from './Icons';
import { maskCNPJ, maskPhone } from '../src/lib/masks';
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

  useEffect(() => {
    if (isOpen) {
      setLocalSettings(settings);
      setErrorMessage(null);
      setSuccessMessage(null);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (localSettings.cnpj && localSettings.cnpj !== '00.000.000/0001-00' && !validateCNPJ(localSettings.cnpj)) {
      setErrorMessage('CNPJ inválido. Verifique os dígitos informados.');
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    onUpdateSettings(localSettings);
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

  return (
    <div
      className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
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

        {/* Segmented Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'profile'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BuildingStorefrontIcon className="h-4 w-4" />
              Perfil da Empresa
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'users'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UsersIcon className="h-4 w-4" />
              Gestão de Contas
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {successMessage && (
            <div className="mb-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2 text-xs font-medium text-emerald-700">
              <CheckCircleIcon className="h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="mb-4 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-xs font-medium text-red-700">
              <ExclamationCircleIcon className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {activeTab === 'profile' ? (
            <form onSubmit={handleSettingsSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Nome da Empresa"
                  value={localSettings.companyName}
                  onChange={(e) => setLocalSettings({ ...localSettings, companyName: e.target.value })}
                  required
                />
                <Input
                  label="CNPJ"
                  value={localSettings.cnpj}
                  onChange={(e) => setLocalSettings({ ...localSettings, cnpj: maskCNPJ(e.target.value) })}
                  placeholder="00.000.000/0001-00"
                  className="font-mono"
                  required
                />
                <Input
                  label="E-mail de Contato"
                  type="email"
                  value={localSettings.email}
                  onChange={(e) => setLocalSettings({ ...localSettings, email: e.target.value })}
                  required
                />
                <Input
                  label="Telefone"
                  value={localSettings.phone}
                  onChange={(e) => setLocalSettings({ ...localSettings, phone: maskPhone(e.target.value) })}
                  placeholder="(00) 00000-0000"
                  className="font-mono"
                  required
                />
                <Input
                  label="Inscrição Estadual"
                  value={localSettings.ie || ''}
                  onChange={(e) => setLocalSettings({ ...localSettings, ie: e.target.value })}
                  placeholder="000.000.000.000"
                />
                <Select
                  label="Regime Tributário (CRT)"
                  value={localSettings.crt || '1'}
                  onChange={(e) => setLocalSettings({ ...localSettings, crt: e.target.value })}
                >
                  <option value="1">Simples Nacional</option>
                  <option value="2">Simples Nacional - Excesso</option>
                  <option value="3">Regime Normal</option>
                </Select>
                <div className="md:col-span-2">
                  <Input
                    label="Endereço Completo"
                    value={localSettings.address}
                    onChange={(e) => setLocalSettings({ ...localSettings, address: e.target.value })}
                    required
                  />
                </div>
                <div className="md:col-span-2 flex items-end gap-4">
                  <div className="flex-1">
                    <Input
                      label="URL do Logotipo"
                      value={localSettings.logoUrl}
                      onChange={(e) => setLocalSettings({ ...localSettings, logoUrl: e.target.value })}
                    />
                  </div>
                  <Avatar
                    src={localSettings.logoUrl}
                    name={localSettings.companyName || 'Engenho do Pão'}
                    size="lg"
                  />
                </div>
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
                <form onSubmit={handleAddUserSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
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
                      onChange={(e) => setNewUser({ ...newUser, role: e.target.value as 'admin' | 'user' })}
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
                          <p className="text-sm font-medium text-slate-900 truncate">{user.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {user.email}
                            <span aria-hidden="true" className="mx-1.5">·</span>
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
    </div>
  );
};

export default ProfileSettingsModal;
