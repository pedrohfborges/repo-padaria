import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Company,
  CompanyProductSetting,
  Order,
  OrderItem,
  Product,
  RecurringOrderConfig,
  SystemSettings,
  User,
} from './types';
import LoginPage from './components/LoginPage';
import Sidebar, { SidebarView } from './components/Sidebar';
import CompanyProfile from './components/CompanyProfile';
import CompanyDetailView from './components/CompanyDetailView';
import ProductManagement from './components/ProductManagement';
import OrderManagement from './components/OrderManagement';
import ScheduledConfirmation from './components/ScheduledConfirmation';
import RouteSettlement from './components/RouteSettlement';
import NotaFiscal from './components/NotaFiscal';
import Reports from './components/Reports';
import ProfileSettingsModal from './components/ProfileSettingsModal';
import { Bars3Icon } from './components/Icons';
import { getDraftSkipKey, saveSkippedProductionDrafts } from './src/services/orderService';
import { api, getToken, onUnauthorized, setToken } from './src/services/api';

const CLOSING_OVERRIDES_KEY = 'monthly_closing_overrides_v1';
const CURRENT_USER_KEY = 'padaria_current_user_v2';

const DEFAULT_LOGO = '/src/assets/images/bakery_brand_logo_1796251717664.jpg';

const FALLBACK_SETTINGS: SystemSettings = {
  companyName: 'Engenho do Pão',
  logoUrl: DEFAULT_LOGO,
  address: '',
  phone: '',
  email: '',
  cnpj: '',
  crt: '1',
  nextNF: 1,
  serie: 1,
};

const loadStoredUser = (): User | null => {
  try {
    if (!getToken()) return null;
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
};

const VIEW_HEADERS: Record<SidebarView, { title: string; subtitle: string }> = {
  products: {
    title: 'Produtos',
    subtitle: 'Catálogo, gramatura e códigos fiscais',
  },
  companies: {
    title: 'Clientes',
    subtitle: 'Cadastro de empresas, preços e recorrência',
  },
  'company-detail': {
    title: 'Detalhes do Cliente',
    subtitle: 'Dados cadastrais, tabela de preços e recorrência',
  },
  'scheduled-confirmation': {
    title: 'Produção & Recorrência',
    subtitle: 'Programação diária e confirmação de pedidos',
  },
  'route-settlement': {
    title: 'Acerto de Rota',
    subtitle: 'Conferência de entregas e impressão térmica',
  },
  'door-sales': {
    title: 'Venda na Porta',
    subtitle: 'Lançamentos rápidos e coleta de assinaturas',
  },
  orders: {
    title: 'Histórico de Pedidos',
    subtitle: 'Pedidos confirmados e lançamentos manuais',
  },
  'manual-order': {
    title: 'Pedido Manual',
    subtitle: 'Lançamento imediato de pedido',
  },
  'nota-fiscal': {
    title: 'Nota Fiscal',
    subtitle: 'Consolidação de pedidos e geração de XML NF-e',
  },
  reports: {
    title: 'Relatórios',
    subtitle: 'Indicadores de vendas e fechamento mensal em PDF',
  },
};

export function App() {
  const [settings, setSettings] = useState<SystemSettings>(FALLBACK_SETTINGS);
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(loadStoredUser);
  const [products, setProducts] = useState<Product[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [skippedDrafts, setSkippedDrafts] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  const [currentView, setCurrentView] = useState<SidebarView>('products');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [reportClosingCompanyId, setReportClosingCompanyId] = useState<
    string | undefined
  >(undefined);

  const loadSeq = useRef(0);

  const applySettings = (s: SystemSettings) =>
    setSettings({ ...s, logoUrl: s.logoUrl || DEFAULT_LOGO });

  const logout = useCallback(() => {
    setToken(null);
    localStorage.removeItem(CURRENT_USER_KEY);
    setCurrentUser(null);
  }, []);

  useEffect(() => {
    onUnauthorized(() => {
      localStorage.removeItem(CURRENT_USER_KEY);
      setCurrentUser(null);
    });
  }, []);

  // Configurações do emitente (nome/logo) são públicas: usadas também na tela de login
  useEffect(() => {
    api.getSettings().then(applySettings).catch(() => undefined);
  }, []);

  const reloadData = useCallback(async () => {
    const seq = ++loadSeq.current;
    const [s, u, p, c, sk] = await Promise.all([
      api.getSettings(),
      api.listUsers(),
      api.listProducts(),
      api.listCompanies(),
      api.listSkippedDrafts(),
    ]);
    if (seq !== loadSeq.current) return; // resposta antiga: descarta
    applySettings(s);
    setUsers(u);
    setProducts(p);
    setCompanies(c);
    setSkippedDrafts(sk);
    // espelho local usado pelo Acerto de Rota (getRouteRecurringOrdersByDate)
    saveSkippedProductionDrafts(sk);
    setSelectedCompanyId((prev) =>
      prev && c.some((x) => x.id === prev) ? prev : c[0]?.id || null
    );
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    setIsLoading(true);
    reloadData()
      .catch((err) => setApiError(err.message || 'Falha ao carregar dados.'))
      .finally(() => setIsLoading(false));
  }, [currentUser, reloadData]);

  /** Executa uma operação na API, exibe erro (se houver) e recarrega o estado do servidor. */
  const run = useCallback(
    async <T,>(op: () => Promise<T>): Promise<T | undefined> => {
      setApiError('');
      try {
        const result = await op();
        await reloadData();
        return result;
      } catch (err: any) {
        setApiError(err?.message || 'Erro ao comunicar com o servidor.');
        reloadData().catch(() => undefined);
        return undefined;
      }
    },
    [reloadData]
  );

  const clearClosingOverridesForCompany = (companyId?: string) => {
    try {
      const raw = localStorage.getItem(CLOSING_OVERRIDES_KEY);
      if (!raw) return;
      if (!companyId) {
        localStorage.removeItem(CLOSING_OVERRIDES_KEY);
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        delete parsed[companyId];
        localStorage.setItem(CLOSING_OVERRIDES_KEY, JSON.stringify(parsed));
      }
    } catch {
      // ignore
    }
  };

  const handleLogin = (user: User, token: string) => {
    setToken(token);
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    setCurrentUser(user);
  };

  const handleAddProduct = (prodData: Omit<Product, 'id'>) => {
    run(() => api.createProduct(prodData));
  };

  const handleUpdateProduct = (updated: Product) => {
    run(() => api.updateProduct(updated));
    clearClosingOverridesForCompany();
  };

  const handleDeleteProduct = (id: string) => {
    run(() => api.deleteProduct(id));
    clearClosingOverridesForCompany();
  };

  const handleAddCompany = async (data: Omit<Company, 'id' | 'orders'>) => {
    const created = await run(() => api.createCompany(data));
    if (created) {
      setSelectedCompanyId(created.id);
      setCurrentView('company-detail');
    }
  };

  const handleUpdateCompany = (updated: Company) => {
    setCompanies((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    run(() => api.updateCompany(updated));
    clearClosingOverridesForCompany(updated.id);
  };

  const handleDeleteCompany = (companyId: string) => {
    run(() => api.deleteCompany(companyId));
    if (selectedCompanyId === companyId) {
      setSelectedCompanyId(null);
      if (currentView === 'company-detail') {
        setCurrentView('companies');
      }
    }
  };

  const handleUpdateProductSettings = (
    companyId: string,
    productSettings: CompanyProductSetting[]
  ) => {
    setCompanies((prev) =>
      prev.map((c) => (c.id === companyId ? { ...c, productSettings } : c))
    );
    run(() => api.updateProductSettings(companyId, productSettings));
    clearClosingOverridesForCompany(companyId);
  };

  const handleUpdateRecurringOrders = (
    companyId: string,
    recurringOrders: RecurringOrderConfig[]
  ) => {
    setCompanies((prev) =>
      prev.map((c) => (c.id === companyId ? { ...c, recurringOrders } : c))
    );
    run(() => api.updateRecurringOrders(companyId, recurringOrders));
  };

  const handleConfirmQueueOrder = (
    companyId: string,
    items: OrderItem[],
    date: string,
    period: 'morning' | 'afternoon',
    existingOrderId?: string
  ) => {
    run(() =>
      api.confirmProduction({ companyId, items, date, period, existingOrderId })
    );
  };

  const handleUnconfirmQueueOrder = (_companyId: string, orderId: string) => {
    run(() => api.unconfirmProduction(orderId));
  };

  const handleDeleteQueueOrder = (
    companyId: string,
    orderId: string,
    period: 'morning' | 'afternoon',
    date: string,
    isDraft: boolean
  ) => {
    const skipKey = getDraftSkipKey(companyId, period, date);
    setSkippedDrafts((prev) => {
      const next = prev.includes(skipKey) ? prev : [...prev, skipKey];
      saveSkippedProductionDrafts(next);
      return next;
    });
    run(() => api.skipProduction({ companyId, orderId, period, date, isDraft }));
  };

  const handleAddOrder = (orderData: Omit<Order, 'id'>) => {
    if (!selectedCompanyId) return;
    const companyId = selectedCompanyId;
    run(() => api.createOrder(companyId, orderData));
  };

  const handleDeleteOrder = (orderId: string) => {
    run(() => api.deleteOrder(orderId));
  };

  const handleUpdateOrderSignature = (
    orderId: string,
    signature: string,
    type: 'seller' | 'buyer'
  ) => {
    run(() => api.updateOrderSignature(orderId, signature, type));
  };

  const handleResetData = async () => {
    if (
      !window.confirm(
        'Isso apaga TODOS os dados do banco e restaura a carga inicial (inclusive usuários). Continuar?'
      )
    ) {
      return;
    }
    setApiError('');
    try {
      await api.resetData();
      localStorage.removeItem(CLOSING_OVERRIDES_KEY);
      logout();
    } catch (err: any) {
      setApiError(err?.message || 'Falha ao restaurar dados.');
    }
  };

  if (!currentUser) {
    return <LoginPage onLogin={handleLogin} settings={settings} />;
  }

  const selectedCompany =
    companies.find((c) => c.id === selectedCompanyId) || null;
  const headerMeta = VIEW_HEADERS[currentView];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        currentView={currentView}
        onNavigate={(view) => {
          if (view !== 'reports') setReportClosingCompanyId(undefined);
          setCurrentView(view);
        }}
        settings={settings}
        user={currentUser}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onResetData={handleResetData}
        onLogout={logout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-10 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 truncate">
                {headerMeta.title}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="text-right hidden sm:block shrink-0">
            <p className="text-xs font-medium text-slate-500">
              {settings.companyName}
            </p>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto">
          {apiError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start justify-between gap-3 text-sm text-red-700 print:hidden">
              <span>{apiError}</span>
              <button
                type="button"
                onClick={() => setApiError('')}
                className="text-xs font-medium text-red-600 hover:text-red-800 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          )}
          {isLoading && companies.length === 0 && (
            <p className="text-sm text-slate-500 mb-4">Carregando dados...</p>
          )}
          {currentView === 'products' && (
            <ProductManagement
              products={products}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
            />
          )}

          {currentView === 'companies' && (
            <CompanyProfile
              companies={companies}
              onSelectCompany={(id) => {
                setSelectedCompanyId(id);
                setCurrentView('company-detail');
              }}
              onAddCompany={handleAddCompany}
              onDeleteCompany={handleDeleteCompany}
            />
          )}

          {currentView === 'company-detail' && selectedCompany && (
            <CompanyDetailView
              company={selectedCompany}
              products={products}
              onBack={() => setCurrentView('companies')}
              onUpdateCompany={handleUpdateCompany}
              onUpdateProductSettings={handleUpdateProductSettings}
              onUpdateRecurringOrders={handleUpdateRecurringOrders}
              onOpenMonthlyClosing={(companyId) => {
                setReportClosingCompanyId(companyId);
                setCurrentView('reports');
              }}
            />
          )}

          {currentView === 'scheduled-confirmation' && (
            <ScheduledConfirmation
              companies={companies}
              products={products}
              settings={settings}
              skippedDrafts={skippedDrafts}
              onConfirmOrder={handleConfirmQueueOrder}
              onUnconfirmOrder={handleUnconfirmQueueOrder}
              onDeleteOrder={handleDeleteQueueOrder}
            />
          )}

          {currentView === 'route-settlement' && (
            <RouteSettlement
              companies={companies}
              products={products}
              settings={settings}
            />
          )}

          {currentView === 'door-sales' && (
            <OrderManagement
              companies={companies}
              selectedCompany={selectedCompany}
              products={products}
              onSelectCompany={(id) => setSelectedCompanyId(id || null)}
              onAddOrder={handleAddOrder}
              onDeleteOrder={handleDeleteOrder}
              onUpdateOrderSignature={handleUpdateOrderSignature}
              isDoorSaleMode
            />
          )}

          {(currentView === 'orders' || currentView === 'manual-order') && (
            <OrderManagement
              companies={companies}
              selectedCompany={selectedCompany}
              products={products}
              onSelectCompany={(id) => setSelectedCompanyId(id || null)}
              onAddOrder={handleAddOrder}
              onDeleteOrder={handleDeleteOrder}
              isManualLaunchMode={currentView === 'manual-order'}
            />
          )}

          {currentView === 'nota-fiscal' && (
            <NotaFiscal
              companies={companies}
              products={products}
              settings={settings}
              onUpdateNextNF={(nextNF) =>
                setSettings((prev) => ({ ...prev, nextNF, serie: 1 }))
              }
            />
          )}

          {currentView === 'reports' && (
            <Reports
              companies={companies}
              products={products}
              settings={settings}
              initialTab={reportClosingCompanyId ? 'closing' : 'overview'}
              initialCompanyId={reportClosingCompanyId}
            />
          )}
        </main>
      </div>

      {isSettingsOpen && (
        <ProfileSettingsModal
          settings={settings}
          users={users}
          onSaveSettings={(newSettings) => {
            applySettings(newSettings);
            run(() => api.saveSettings(newSettings));
          }}
          onAddUser={(newUser) => run(() => api.createUser(newUser))}
          onDeleteUser={(userId) => run(() => api.deleteUser(userId))}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
