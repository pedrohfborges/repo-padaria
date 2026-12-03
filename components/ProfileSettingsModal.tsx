import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { SystemSettings, User } from '../types';
import Button from './common/Button';
import Input from './common/Input';
import Select from './common/Select';
import Avatar from './common/Avatar';
import { maskCNPJ, maskPhone } from '../src/lib/masks';
import { XMarkIcon, TrashIcon, UserPlusIcon, CheckIcon } from './Icons';

interface ProfileSettingsModalProps {
  settings: SystemSettings;
  users: User[];
  onSaveSettings: (newSettings: SystemSettings) => void;
  onAddUser: (user: Omit<User, 'id' | 'createdAt'> & { password: string }) => void;
  onDeleteUser: (userId: string) => void;
  onClose: () => void;
}

const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  settings,
  users,
  onSaveSettings,
  onAddUser,
  onDeleteUser,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'company' | 'users'>('company');
  const [formData, setFormData] = useState<SystemSettings>({ ...settings });
  const [savedNotice, setSavedNotice] = useState(false);

  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'user'>('user');
  const [newUserPassword, setNewUserPassword] = useState('');

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...formData,
      nextNF: Math.max(1, Number(formData.nextNF) || 1),
      serie: 1,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormData((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim() || newUserPassword.length < 4) return;
    onAddUser({
      name: newUserName.trim(),
      email: newUserEmail.trim().toLowerCase(),
      role: newUserRole,
      password: newUserPassword,
    });
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPassword('');
    setNewUserRole('user');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Configurações da Empresa e Acesso
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dados fiscais do emitente para NF-e e gerenciamento de usuários
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 border-b border-slate-200 flex gap-6 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setActiveTab('company')}
            className={`py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'company'
                ? 'border-orange-600 text-orange-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Dados da Padaria (Emitente)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`py-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'border-orange-600 text-orange-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Usuários ({users.length})
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {activeTab === 'company' ? (
            <form onSubmit={handleSaveCompany} className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <Avatar src={formData.logoUrl} name={formData.companyName} size="lg" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-700">Logotipo da Padaria</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Exibido no menu lateral, tela de login e cabeçalhos
                  </p>
                </div>
                <label className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                  Alterar imagem
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Razão Social / Nome Fantasia"
                  value={formData.companyName}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, companyName: e.target.value }))
                  }
                  required
                />
                <Input
                  label="CNPJ do Emitente"
                  value={formData.cnpj}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, cnpj: maskCNPJ(e.target.value) }))
                  }
                  placeholder="00.000.000/0001-00"
                  required
                />
                <Input
                  label="Inscrição Estadual (IE)"
                  value={formData.ie || ''}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, ie: e.target.value }))
                  }
                  placeholder="0019419260070"
                />
                <Select
                  label="Regime Tributário (CRT)"
                  value={formData.crt || '1'}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, crt: e.target.value }))
                  }
                >
                  <option value="1">1 — Simples Nacional</option>
                  <option value="2">2 — Simples Nacional (Excesso Sublimite)</option>
                  <option value="3">3 — Regime Normal</option>
                </Select>
                <Input
                  label="Telefone"
                  value={formData.phone}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, phone: maskPhone(e.target.value) }))
                  }
                />
                <Input
                  label="E-mail"
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, email: e.target.value }))
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <Input
                    label="Endereço Completo"
                    value={formData.address}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, address: e.target.value }))
                    }
                  />
                </div>
                <Input
                  label="Próximo Nº NF-e (Série 1)"
                  type="number"
                  min={1}
                  value={formData.nextNF ?? 3812}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      nextNF: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                <div className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                  {savedNotice && (
                    <>
                      <CheckIcon className="h-4 w-4" />
                      Alterações salvas com sucesso.
                    </>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={onClose}>
                    Fechar
                  </Button>
                  <Button type="submit">Salvar Configurações</Button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateUser}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Novo Usuário
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Input
                    label="Nome"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Ex: João Silva"
                    required
                  />
                  <Input
                    label="E-mail"
                    type="email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="joao@padaria.com"
                    required
                  />
                  <Input
                    label="Senha"
                    type="password"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="mín. 4 caracteres"
                    minLength={4}
                    autoComplete="new-password"
                    required
                  />
                  <Select
                    label="Perfil"
                    value={newUserRole}
                    onChange={(e) =>
                      setNewUserRole(e.target.value as 'admin' | 'user')
                    }
                  >
                    <option value="user">Operador</option>
                    <option value="admin">Administrador</option>
                  </Select>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" className="px-3 py-1.5 text-xs">
                    <UserPlusIcon className="h-4 w-4" />
                    Adicionar Usuário
                  </Button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {users.map((user) => (
                  <div
                    key={user.id}
                    className="px-4 py-3 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {user.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-medium text-slate-600 px-2.5 py-0.5 rounded-md bg-slate-100">
                        {user.role === 'admin' ? 'Admin' : 'Operador'}
                      </span>
                      {users.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteUser(user.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remover usuário"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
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
