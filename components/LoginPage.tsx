import React, { useState } from 'react';
import { SystemSettings, User } from '../types';
import Button from './common/Button';
import Input from './common/Input';
import Avatar from './common/Avatar';
import { ArrowRightOnRectangleIcon, ExclamationCircleIcon } from './Icons';

interface LoginPageProps {
  onLogin: (user: User) => void;
  settings: SystemSettings;
  users: User[];
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin, settings, users }) => {
  const [email, setEmail] = useState('admin@padaria.com');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const normalized = email.trim().toLowerCase();
    const matchedUser = users.find(
      (u) =>
        u.email.toLowerCase() === normalized ||
        (normalized === 'admin' && u.role === 'admin')
    );

    if (!matchedUser) {
      setError('Usuário não encontrado. Verifique o e-mail informado.');
      return;
    }

    if (password.trim().length < 3) {
      setError('Informe sua senha de acesso.');
      return;
    }

    onLogin(matchedUser);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-7 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center mb-7">
          <Avatar
            src={settings.logoUrl}
            name={settings.companyName}
            size="xl"
            className="mb-4 rounded-xl"
          />
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {settings.companyName}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Acesse o painel de gestão operacional e fiscal
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
            <ExclamationCircleIcon className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="E-mail de acesso"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@padaria.com"
            required
          />
          <Input
            label="Senha"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            required
          />

          <Button type="submit" className="w-full py-2.5 mt-2">
            <ArrowRightOnRectangleIcon className="h-4 w-4" />
            Entrar no Sistema
          </Button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-500 mb-2">Contas disponíveis:</p>
          <div className="flex flex-wrap gap-2">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setEmail(u.email);
                  setPassword('123456');
                  setError('');
                }}
                className="text-xs px-2.5 py-1 rounded-md bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 border border-slate-200/80 transition-colors cursor-pointer"
              >
                {u.name} ({u.role === 'admin' ? 'Admin' : 'Operador'})
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
