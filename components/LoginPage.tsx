import React, { useState } from 'react';
import { SystemSettings, User } from '../types';
import { api } from '../src/services/api';
import Button from './common/Button';
import Input from './common/Input';
import Avatar from './common/Avatar';
import { ArrowRightOnRectangleIcon, ExclamationCircleIcon } from './Icons';

interface LoginPageProps {
  onLogin: (user: User, token: string) => void;
  settings: SystemSettings;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin, settings }) => {
  const [email, setEmail] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Informe usuário e senha.');
      return;
    }

    setIsSubmitting(true);
    try {
      const { token, user } = await api.login(email.trim().toLowerCase(), password);
      onLogin(user, token);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível conectar ao servidor.');
    } finally {
      setIsSubmitting(false);
    }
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
            label="E-mail ou usuário"
            type="text"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin"
            required
          />
          <Input
            label="Senha"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            autoComplete="current-password"
            required
          />

          <Button type="submit" className="w-full py-2.5 mt-2" disabled={isSubmitting}>
            <ArrowRightOnRectangleIcon className="h-4 w-4" />
            {isSubmitting ? 'Entrando...' : 'Entrar no Sistema'}
          </Button>
        </form>

        <p className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500">
          Acesso inicial: usuário <span className="font-mono">admin</span> / senha{' '}
          <span className="font-mono">admin</span>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
