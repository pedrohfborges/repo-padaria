import React, { useState } from 'react';
import {
  BuildingStorefrontIcon,
  Bars3Icon,
  XMarkIcon,
  ArrowRightOnRectangleIcon,
  ClipboardDocumentListIcon,
  TagIcon,
  ShoppingBagIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  ChartBarIcon,
  ArchiveBoxIcon,
  Cog6ToothIcon,
  BookOpenIcon,
  BeakerIcon,
} from './Icons';
import { User, SystemSettings } from '../types';
import ProfileSettingsModal from './ProfileSettingsModal';
import Avatar from './common/Avatar';

export type View =
  | 'companies'
  | 'orders'
  | 'door-sales'
  | 'products'
  | 'recipes'
  | 'ingredients'
  | 'scheduled-confirmation'
  | 'manual-order'
  | 'invoices'
  | 'reports'
  | 'route-settlement'
  | 'scheduled-confirmation-morning'
  | 'scheduled-confirmation-afternoon';

interface SidebarProps {
  currentView: View;
  setCurrentView: (view: View) => void;
  onLogout: () => void;
  settings: SystemSettings;
  onUpdateSettings: (settings: SystemSettings) => void;
  users: User[];
  currentUser: User;
  onAddUser: (user: Omit<User, 'id' | 'createdAt'>) => void;
  onUpdateUser: (user: User) => void;
  onDeleteUser: (userId: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  setCurrentView,
  onLogout,
  settings,
  onUpdateSettings,
  users,
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const isAdmin = currentUser.role === 'admin';

  const navGroups: {
    label: string;
    items: { id: View; label: string; icon: React.ReactElement }[];
  }[] = isAdmin
    ? [
        {
          label: 'Cadastros',
          items: [
            { id: 'products', label: 'Produtos', icon: <TagIcon className="h-5 w-5" /> },
            { id: 'companies', label: 'Clientes', icon: <BuildingStorefrontIcon className="h-5 w-5" /> },
            { id: 'recipes', label: 'Receitas', icon: <BookOpenIcon className="h-5 w-5" /> },
            { id: 'ingredients', label: 'Ingredientes', icon: <BeakerIcon className="h-5 w-5" /> },
          ],
        },
        {
          label: 'Operação Diária',
          items: [
            {
              id: 'scheduled-confirmation',
              label: 'Produção & Recorrência',
              icon: <CheckCircleIcon className="h-5 w-5" />,
            },
            { id: 'route-settlement', label: 'Acerto de Rota', icon: <ArchiveBoxIcon className="h-5 w-5" /> },
            { id: 'door-sales', label: 'Venda na Porta', icon: <ShoppingBagIcon className="h-5 w-5" /> },
          ],
        },
        {
          label: 'Gestão & Fiscal',
          items: [
            { id: 'orders', label: 'Histórico de Pedidos', icon: <ClipboardDocumentListIcon className="h-5 w-5" /> },
            { id: 'invoices', label: 'Nota Fiscal', icon: <DocumentTextIcon className="h-5 w-5" /> },
            { id: 'reports', label: 'Relatórios', icon: <ChartBarIcon className="h-5 w-5" /> },
          ],
        },
      ]
    : [
        {
          label: 'Operação',
          items: [
            { id: 'door-sales', label: 'Venda na Porta', icon: <ShoppingBagIcon className="h-5 w-5" /> },
          ],
        },
      ];

  const isItemActive = (id: View) => {
    if (id === 'scheduled-confirmation') {
      return (
        currentView === 'scheduled-confirmation' ||
        currentView === 'scheduled-confirmation-morning' ||
        currentView === 'scheduled-confirmation-afternoon'
      );
    }
    return currentView === id;
  };

  const brandSrc =
    settings.logoUrl && !settings.logoUrl.includes('picsum.photos')
      ? settings.logoUrl
      : '/src/assets/images/bakery_brand_logo_1796113616911.jpg';

  const NavContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/90">
      {/* Brand Header */}
      <div className="px-4 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={brandSrc} name={settings.companyName || 'Engenho do Pão'} size="md" />
          <div className="min-w-0">
            <h2 className="text-sm font-display font-bold text-slate-900 truncate">
              {settings.companyName || 'Engenho do Pão'}
            </h2>
            <p className="text-xs text-slate-400 truncate">Gestão de Padaria</p>
          </div>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            title="Configurações da empresa e contas"
            aria-label="Configurações da empresa e contas"
          >
            <Cog6ToothIcon className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Menu principal">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isItemActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCurrentView(item.id);
                      setIsOpen(false);
                    }}
                    className={`flex items-center w-full px-3 py-2.5 rounded-lg text-sm transition-colors duration-150 text-left cursor-pointer ${
                      active
                        ? 'bg-orange-50 text-orange-700 font-semibold'
                        : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`shrink-0 ${
                        active ? 'text-orange-600' : 'text-slate-400'
                      }`}
                    >
                      {React.cloneElement(item.icon as React.ReactElement<any>, {
                        className: 'h-[18px] w-[18px]',
                      })}
                    </span>
                    <span className="ml-3 truncate whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Actions */}
      <div className="p-3 border-t border-slate-100 space-y-1.5">
        <div className="px-3 py-2 flex items-center gap-2.5">
          <Avatar name={currentUser.name} size="sm" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{currentUser.name}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {isAdmin ? 'Administrador' : 'Usuário · Venda na Porta'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onLogout();
            setIsOpen(false);
          }}
          className="flex items-center w-full px-3 py-2 rounded-lg text-sm font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
        >
          <ArrowRightOnRectangleIcon className="h-[18px] w-[18px] text-slate-400 shrink-0" />
          <span className="ml-3 whitespace-nowrap">Sair</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Menu Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-3.5 left-3.5 z-30 md:hidden p-2 bg-white border border-slate-200 rounded-lg shadow-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
        aria-label="Abrir menu"
      >
        {isOpen ? <XMarkIcon className="h-5 w-5" /> : <Bars3Icon className="h-5 w-5" />}
      </button>

      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 h-screen sticky top-0 flex-shrink-0">
        <NavContent />
      </aside>

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-y-0 left-0 z-30 w-64 transform ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } transition-transform duration-200 ease-out md:hidden`}
      >
        <NavContent />
      </div>
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] z-20 md:hidden"
        />
      )}

      {isAdmin && (
        <ProfileSettingsModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          users={users}
          currentUserId={currentUser.id}
          onAddUser={onAddUser}
          onUpdateUser={onUpdateUser}
          onDeleteUser={onDeleteUser}
        />
      )}
    </>
  );
};

export default Sidebar;
