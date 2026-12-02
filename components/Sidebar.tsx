import React from 'react';
import { SystemSettings, User } from '../types';
import Avatar from './common/Avatar';
import {
  TagIcon,
  UsersIcon,
  CheckCircleIcon,
  ShoppingBagIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  ChartBarIcon,
  ArrowPathIcon,
  ArrowRightOnRectangleIcon,
  Cog6ToothIcon,
  XMarkIcon,
  RocketLaunchIcon,
} from './Icons';

export type SidebarView =
  | 'products'
  | 'companies'
  | 'company-detail'
  | 'scheduled-confirmation'
  | 'route-settlement'
  | 'door-sales'
  | 'orders'
  | 'manual-order'
  | 'nota-fiscal'
  | 'reports';

interface SidebarProps {
  currentView: SidebarView;
  onNavigate: (view: SidebarView) => void;
  settings: SystemSettings;
  user: User;
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onResetData: () => void;
  onLogout: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onNavigate,
  settings,
  user,
  isOpen,
  onClose,
  onOpenSettings,
  onResetData,
  onLogout,
}) => {
  const navGroups = [
    {
      label: 'Cadastros',
      items: [
        {
          id: 'products' as SidebarView,
          label: 'Produtos',
          icon: TagIcon,
          active: currentView === 'products',
        },
        {
          id: 'companies' as SidebarView,
          label: 'Clientes',
          icon: UsersIcon,
          active: currentView === 'companies' || currentView === 'company-detail',
        },
      ],
    },
    {
      label: 'Operação Diária',
      items: [
        {
          id: 'scheduled-confirmation' as SidebarView,
          label: 'Produção & Recorrência',
          icon: CheckCircleIcon,
          active: currentView === 'scheduled-confirmation',
        },
        {
          id: 'route-settlement' as SidebarView,
          label: 'Acerto de Rota',
          icon: RocketLaunchIcon,
          active: currentView === 'route-settlement',
        },
        {
          id: 'door-sales' as SidebarView,
          label: 'Venda na Porta',
          icon: ShoppingBagIcon,
          active: currentView === 'door-sales',
        },
      ],
    },
    {
      label: 'Gestão & Fiscal',
      items: [
        {
          id: 'orders' as SidebarView,
          label: 'Histórico de Pedidos',
          icon: ClipboardDocumentListIcon,
          active: currentView === 'orders' || currentView === 'manual-order',
        },
        {
          id: 'nota-fiscal' as SidebarView,
          label: 'Nota Fiscal',
          icon: DocumentTextIcon,
          active: currentView === 'nota-fiscal',
        },
        {
          id: 'reports' as SidebarView,
          label: 'Relatórios',
          icon: ChartBarIcon,
          active: currentView === 'reports',
        },
      ],
    },
  ];

  const handleSelect = (view: SidebarView) => {
    onNavigate(view);
    onClose();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden print:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 print:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
            title="Configurações da Empresa"
          >
            <Avatar src={settings.logoUrl} name={settings.companyName} size="sm" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate group-hover:text-orange-600 transition-colors">
                {settings.companyName}
              </p>
              <p className="text-[11px] text-slate-500 truncate">Gestão de Padaria</p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Configurações"
            >
              <Cog6ToothIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 lg:hidden cursor-pointer"
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left ${
                        item.active
                          ? 'bg-orange-50 text-orange-700'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          item.active ? 'text-orange-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-1 shrink-0">
          <button
            type="button"
            onClick={onResetData}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <ArrowPathIcon className="h-4 w-4 text-slate-400" />
            <span>Resetar Dados</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <ArrowRightOnRectangleIcon className="h-4 w-4" />
            <span>Sair</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
