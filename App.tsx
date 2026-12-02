import React, { useState, useEffect } from 'react';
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
import {
  getDraftSkipKey,
  getLocalDateString,
  getSkippedProductionDrafts,
  saveSkippedProductionDrafts,
} from './src/services/orderService';

const STORAGE_KEYS = {
  SETTINGS: 'padaria_settings_v2',
  USERS: 'padaria_users_v2',
  COMPANIES: 'padaria_companies_v2',
  PRODUCTS: 'padaria_products_v2',
  CURRENT_USER: 'padaria_current_user_v2',
  CLOSING_OVERRIDES: 'monthly_closing_overrides_v1',
};

const DEFAULT_LOGO = '/src/assets/images/bakery_brand_logo_1796251717664.jpg';

const INITIAL_SETTINGS: SystemSettings = {
  companyName: 'Engenho do Pão',
  logoUrl: DEFAULT_LOGO,
  address: 'Rua Principal, 123',
  phone: '(31)99999-9999',
  email: 'contato@engenhodopao.com.br',
  cnpj: '00.000.000/0001-00',
  ie: '0019419260070',
  crt: '1',
  nextNF: 3812,
  serie: 1,
};

const INITIAL_USERS: User[] = [
  {
    id: 'user-admin',
    name: 'Administrador',
    email: 'admin@padaria.com',
    role: 'admin',
    createdAt: new Date().toISOString(),
  },
];

const INITIAL_PRODUCTS: Product[] = [
  {
    id: '0000000000001',
    name: 'Pão Francês',
    gramsPerUnit: 50,
    ncm: '19059090',
    cfop: '5102',
  },
  {
    id: '0000000000002',
    name: 'Pão de Queijo',
    gramsPerUnit: 50,
    ncm: '19059090',
    cfop: '5102',
  },
  {
    id: '0000000000003',
    name: 'Pão de Leite',
    gramsPerUnit: 55,
    ncm: '19059090',
    cfop: '5102',
  },
];

const buildInitialCompanies = (): Company[] => {
  const today = getLocalDateString(0);
  const yesterday = getLocalDateString(-1);

  return [
    {
      id: 'comp-doce-pao',
      name: 'Padaria Doce Pão',
      type: 'PJ',
      cnpj: '15.320.346/0001-44',
      inscricaoEstadual: '213123123',
      address: 'Rua das Flores',
      number: 'S/N',
      bairro: 'Centro',
      cep: '01234-567',
      municipio: 'Belo Horizonte',
      uf: 'MG',
      phone: '(11)98765-4321',
      logoUrl: '',
      emiteNF: true,
      isRouteCustomer: true,
      doorSale: true,
      orderScheduling: true,
      productSettings: [
        { productId: '0000000000001', buys: true, price: 0.75, priceUnit: 'UNID' },
        { productId: '0000000000002', buys: true, price: 5.5, priceUnit: 'UNID' },
      ],
      recurringOrders: [
        {
          period: 'morning',
          items: [{ productName: 'Pão Francês', quantity: 50 }],
          recurrence: { type: 'daily' },
        },
        {
          period: 'afternoon',
          items: [
            { productName: 'Pão Francês', quantity: 15 },
            { productName: 'Pão de Queijo', quantity: 20 },
          ],
          recurrence: { type: 'weekdays' },
        },
      ],
      orders: [
        {
          id: 'ord-seed-1',
          date: yesterday,
          period: 'morning',
          status: 'confirmed',
          items: [
            {
              id: 'it-1',
              productName: 'Pão Francês',
              quantity: 50,
              price: 0.75,
              billedByWeight: false,
              gramsPerUnit: 50,
            },
          ],
        },
        {
          id: 'ord-seed-2',
          date: today,
          period: 'morning',
          status: 'confirmed',
          items: [
            {
              id: 'it-2',
              productName: 'Pão Francês',
              quantity: 50,
              price: 0.75,
              billedByWeight: false,
              gramsPerUnit: 50,
            },
          ],
        },
        {
          id: 'ord-seed-3',
          date: today,
          period: 'afternoon',
          status: 'confirmed',
          items: [
            {
              id: 'it-3',
              productName: 'Pão Francês',
              quantity: 15,
              price: 0.75,
              billedByWeight: false,
              gramsPerUnit: 50,
            },
            {
              id: 'it-4',
              productName: 'Pão de Queijo',
              quantity: 20,
              price: 5.5,
              billedByWeight: false,
              gramsPerUnit: 50,
            },
          ],
        },
      ],
    },
  ];
};

const loadStored = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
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
  const [settings, setSettings] = useState<SystemSettings>(() => {
    const loaded = loadStored(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS);
    if (!loaded.logoUrl || loaded.logoUrl.includes('picsum.photos')) {
      return { ...loaded, logoUrl: DEFAULT_LOGO };
    }
    return loaded;
  });
  const [users, setUsers] = useState<User[]>(() =>
    loadStored(STORAGE_KEYS.USERS, INITIAL_USERS)
  );
  const [currentUser, setCurrentUser] = useState<User | null>(() =>
    loadStored<User | null>(STORAGE_KEYS.CURRENT_USER, null)
  );
  const [products, setProducts] = useState<Product[]>(() =>
    loadStored(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS)
  );
  const [companies, setCompanies] = useState<Company[]>(() =>
    loadStored(STORAGE_KEYS.COMPANIES, buildInitialCompanies())
  );
  const [skippedDrafts, setSkippedDrafts] = useState<string[]>(() =>
    getSkippedProductionDrafts()
  );

  const [currentView, setCurrentView] = useState<SidebarView>('products');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    companies[0]?.id || null
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [reportClosingCompanyId, setReportClosingCompanyId] = useState<
    string | undefined
  >(undefined);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.COMPANIES, JSON.stringify(companies));
  }, [companies]);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(
        STORAGE_KEYS.CURRENT_USER,
        JSON.stringify(currentUser)
      );
    } else {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
    }
  }, [currentUser]);

  const clearClosingOverridesForCompany = (companyId?: string) => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CLOSING_OVERRIDES);
      if (!raw) return;
      if (!companyId) {
        localStorage.removeItem(STORAGE_KEYS.CLOSING_OVERRIDES);
        return;
      }
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        delete parsed[companyId];
        localStorage.setItem(
          STORAGE_KEYS.CLOSING_OVERRIDES,
          JSON.stringify(parsed)
        );
      }
    } catch {
      // ignore
    }
  };

  const handleAddProduct = (prodData: Omit<Product, 'id'>) => {
    const newProd: Product = {
      ...prodData,
      id: Date.now().toString().padStart(13, '0').slice(-13),
    };
    setProducts((prev) => [...prev, newProd]);
  };

  const handleUpdateProduct = (updated: Product) => {
    const previous = products.find((p) => p.id === updated.id);
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

    if (previous && previous.name !== updated.name) {
      setCompanies((prev) =>
        prev.map((c) => ({
          ...c,
          recurringOrders: c.recurringOrders?.map((r) => ({
            ...r,
            items: r.items.map((it) =>
              it.productName === previous.name
                ? { ...it, productName: updated.name }
                : it
            ),
          })),
        }))
      );
    }

    clearClosingOverridesForCompany();
  };

  const handleDeleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCompanies((prev) =>
      prev.map((c) => ({
        ...c,
        productSettings: c.productSettings?.filter((s) => s.productId !== id),
      }))
    );
    clearClosingOverridesForCompany();
  };

  const handleAddCompany = (data: Omit<Company, 'id' | 'orders'>) => {
    const newCompany: Company = {
      ...data,
      id: `comp-${Date.now()}`,
      orders: [],
    };
    setCompanies((prev) => [...prev, newCompany]);
    setSelectedCompanyId(newCompany.id);
    setCurrentView('company-detail');
  };

  const handleUpdateCompany = (updated: Company) => {
    setCompanies((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    clearClosingOverridesForCompany(updated.id);
  };

  const handleDeleteCompany = (companyId: string) => {
    setCompanies((prev) => prev.filter((c) => c.id !== companyId));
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
    clearClosingOverridesForCompany(companyId);
  };

  const handleUpdateRecurringOrders = (
    companyId: string,
    recurringOrders: RecurringOrderConfig[]
  ) => {
    setCompanies((prev) =>
      prev.map((c) => (c.id === companyId ? { ...c, recurringOrders } : c))
    );
  };

  const handleConfirmQueueOrder = (
    companyId: string,
    items: OrderItem[],
    date: string,
    period: 'morning' | 'afternoon',
    existingOrderId?: string
  ) => {
    const skipKey = getDraftSkipKey(companyId, period, date);
    if (skippedDrafts.includes(skipKey)) {
      const nextSkipped = skippedDrafts.filter((k) => k !== skipKey);
      setSkippedDrafts(nextSkipped);
      saveSkippedProductionDrafts(nextSkipped);
    }

    setCompanies((prev) =>
      prev.map((c) => {
        if (c.id !== companyId) return c;
        if (existingOrderId) {
          return {
            ...c,
            orders: c.orders.map((o) =>
              o.id === existingOrderId
                ? { ...o, items, status: 'confirmed' as const }
                : o
            ),
          };
        }
        const newOrder: Order = {
          id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date,
          period,
          items,
          status: 'confirmed',
        };
        return { ...c, orders: [newOrder, ...c.orders] };
      })
    );
  };

  const handleUnconfirmQueueOrder = (companyId: string, orderId: string) => {
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === companyId
          ? {
              ...c,
              orders: c.orders.map((o) =>
                o.id === orderId ? { ...o, status: 'pending' as const } : o
              ),
            }
          : c
      )
    );
  };

  const handleDeleteQueueOrder = (
    companyId: string,
    orderId: string,
    period: 'morning' | 'afternoon',
    date: string,
    isDraft: boolean
  ) => {
    const skipKey = getDraftSkipKey(companyId, period, date);
    if (!skippedDrafts.includes(skipKey)) {
      const nextSkipped = [...skippedDrafts, skipKey];
      setSkippedDrafts(nextSkipped);
      saveSkippedProductionDrafts(nextSkipped);
    }

    if (!isDraft) {
      setCompanies((prev) =>
        prev.map((c) =>
          c.id === companyId
            ? { ...c, orders: c.orders.filter((o) => o.id !== orderId) }
            : c
        )
      );
    }
  };

  const handleAddOrder = (orderData: Omit<Order, 'id'>) => {
    if (!selectedCompanyId) return;
    const newOrder: Order = {
      ...orderData,
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === selectedCompanyId
          ? { ...c, orders: [newOrder, ...c.orders] }
          : c
      )
    );
  };

  const handleDeleteOrder = (orderId: string) => {
    if (!selectedCompanyId) return;
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === selectedCompanyId
          ? { ...c, orders: c.orders.filter((o) => o.id !== orderId) }
          : c
      )
    );
  };

  const handleUpdateOrderSignature = (
    orderId: string,
    signature: string,
    type: 'seller' | 'buyer'
  ) => {
    if (!selectedCompanyId) return;
    const nowIso = new Date().toISOString();
    setCompanies((prev) =>
      prev.map((c) => {
        if (c.id !== selectedCompanyId) return c;
        return {
          ...c,
          orders: c.orders.map((o) => {
            if (o.id !== orderId) return o;
            return type === 'seller'
              ? { ...o, sellerSignature: signature, sellerSignatureTime: nowIso }
              : { ...o, buyerSignature: signature, buyerSignatureTime: nowIso };
          }),
        };
      })
    );
  };

  const handleResetData = () => {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    saveSkippedProductionDrafts([]);
    setSkippedDrafts([]);
    setSettings(INITIAL_SETTINGS);
    setUsers(INITIAL_USERS);
    setProducts(INITIAL_PRODUCTS);
    const freshCompanies = buildInitialCompanies();
    setCompanies(freshCompanies);
    setSelectedCompanyId(freshCompanies[0]?.id || null);
    setCurrentView('products');
  };

  if (!currentUser) {
    return (
      <LoginPage
        onLogin={(user) => setCurrentUser(user)}
        settings={settings}
        users={users}
      />
    );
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
        onLogout={() => setCurrentUser(null)}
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
          onSaveSettings={(newSettings) => setSettings(newSettings)}
          onAddUser={(newUser) =>
            setUsers((prev) => [
              ...prev,
              {
                ...newUser,
                id: `user-${Date.now()}`,
                createdAt: new Date().toISOString(),
              },
            ])
          }
          onDeleteUser={(userId) =>
            setUsers((prev) => prev.filter((u) => u.id !== userId))
          }
          onClose={() => setIsSettingsOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
