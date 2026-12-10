import React, { useState } from 'react';
import Input from './common/Input';
import Button from './common/Button';

interface LoginPageProps {
  onLogin: (user: string, pass: string) => boolean;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const success = onLogin(username, password);
    if (!success) {
      setError('Usuário ou senha inválidos. Tente novamente.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200/90 shadow-lg overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch animate-fade-in">
        {/* Left Visual Panel */}
        <div className="hidden md:block md:col-span-6 relative bg-slate-900 min-h-[480px]">
          <img
            src="/src/assets/images/bakery_login_hero_1796113617062.jpg"
            alt="Balcão da padaria Engenho do Pão"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent flex flex-col justify-end p-8">
            <p className="text-xs font-medium text-orange-300 tracking-wide mb-1.5">
              Engenho do Pão
            </p>
            <h2 className="text-2xl font-display font-semibold text-white leading-snug">
              Gestão diária de produção, rotas e clientes em um só lugar.
            </h2>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-8">
            <img
              src="/src/assets/images/bakery_brand_logo_1796113616911.jpg"
              alt="Logo Engenho do Pão"
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-xl object-cover border border-slate-200"
            />
            <div>
              <h1 className="text-lg font-display font-bold text-slate-900 leading-tight">
                Engenho do Pão
              </h1>
              <p className="text-xs text-slate-500">
                Sistema de Gestão de Padaria
              </p>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-xl font-display font-semibold text-slate-900">
              Acessar painel
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Entre com suas credenciais para gerenciar pedidos e entregas.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Usuário ou e-mail"
              name="username"
              placeholder="Ex: admin ou operador"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
            />
            <Input
              label="Senha"
              name="password"
              type="password"
              placeholder="Digite sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />

            {error && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg"
              >
                <p className="text-xs font-medium text-red-700">{error}</p>
              </div>
            )}

            <Button type="submit" className="w-full py-2.5 mt-2">
              Entrar no sistema
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 space-y-1.5 text-xs text-slate-400">
            <div className="flex items-center justify-between">
              <span>Administrador</span>
              <span className="font-mono text-slate-500">admin / admin</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Usuário (Venda na Porta)</span>
              <span className="font-mono text-slate-500">operador / 1234</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
