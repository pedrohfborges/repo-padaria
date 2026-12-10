import React, { useState, useEffect } from 'react';
import { Company, Ingredient, Order, Product, Recipe, User, SystemSettings } from './types';
import Sidebar, { View } from './components/Sidebar';
import CompanyManagement from './components/CompanyProfile';
import LoginPage from './components/LoginPage';
import OrderManagement from './components/OrderManagement';
import ProductManagement from './components/ProductManagement';
import RecipeManagement from './components/RecipeManagement';
import IngredientManagement from './components/IngredientManagement';
import CompanyDetailView from './components/CompanyDetailView';
import ScheduledConfirmation from './components/ScheduledConfirmation';
import RouteSettlement from './components/RouteSettlement';
import NotaFiscal from './components/NotaFiscal';
import Reports, { ReportsTab } from './components/Reports';
import {
  getEffectiveOrderUnitPrice,
  getProductGramsPerUnit,
  getSettingPriceUnit,
} from './src/lib/pricing';
import { normalizeStoredIngredient } from './src/lib/ingredientCosting';
import {
  authenticateUser,
  buildDefaultUsers,
  normalizeStoredUsers,
} from './src/lib/auth';

const loadFromLocalStorage = <T,>(key: string, defaultValue: T): T => {
  try {
    const storedValue = localStorage.getItem(key);
    if (storedValue) return JSON.parse(storedValue);
  } catch (error) {
    console.error(`Error loading ${key}`, error);
  }
  return defaultValue;
};

const saveToLocalStorage = <T,>(key: string, value: T) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Error saving ${key}`, error);
  }
};

const initialProducts: Product[] = [
  { id: 'prod-1', name: 'Pão Francês', ncm: '19059090', gramsPerUnit: 50 },
  { id: 'prod-2', name: 'Pão de Queijo', ncm: '19059090', gramsPerUnit: 50 },
  { id: 'prod-3', name: 'Bolo de Cenoura', ncm: '19059090', gramsPerUnit: 400 },
];

const initialRecipes: Recipe[] = [
  {
    id: 'rec-1',
    productId: 'prod-1',
    productName: 'Pão Francês',
    yieldQuantity: 160,
    ingredients: [
      { id: 'ing-1', ingredientId: 'cat-ing-1', name: 'Farinha de Trigo', quantity: 5, unit: 'kg' },
      { id: 'ing-2', ingredientId: 'cat-ing-2', name: 'Água Gelada', quantity: 3, unit: 'L' },
      { id: 'ing-3', ingredientId: 'cat-ing-3', name: 'Sal', quantity: 100, unit: 'g' },
      { id: 'ing-4', ingredientId: 'cat-ing-4', name: 'Fermento Biológico', quantity: 50, unit: 'g' },
      { id: 'ing-5', ingredientId: 'cat-ing-5', name: 'Melhorador', quantity: 50, unit: 'g' },
    ],
  },
];

const initialIngredients: Ingredient[] = [
  {
    id: 'cat-ing-1',
    name: 'Farinha de Trigo',
    defaultUnit: 'kg',
    purchaseQuantity: 25,
    currentPrice: 95,
    priceHistory: [
      { id: 'ph-f1', date: '2026-10-10', price: 88, purchaseQuantity: 25, unit: 'kg', notes: 'Saco 25kg' },
      { id: 'ph-f2', date: '2026-11-10', price: 92, purchaseQuantity: 25, unit: 'kg', notes: 'Saco 25kg' },
      { id: 'ph-f3', date: '2026-12-01', price: 95, purchaseQuantity: 25, unit: 'kg', notes: 'Saco 25kg' },
    ],
    notes: 'Saco 25kg',
  },
  {
    id: 'cat-ing-2',
    name: 'Água Gelada',
    defaultUnit: 'L',
    purchaseQuantity: 20,
    currentPrice: 0.4,
    priceHistory: [
      { id: 'ph-a1', date: '2026-11-01', price: 0.4, purchaseQuantity: 20, unit: 'L' },
    ],
  },
  {
    id: 'cat-ing-3',
    name: 'Sal',
    defaultUnit: 'kg',
    purchaseQuantity: 1,
    currentPrice: 2.5,
    priceHistory: [
      { id: 'ph-s1', date: '2026-11-01', price: 2.3, purchaseQuantity: 1, unit: 'kg' },
      { id: 'ph-s2', date: '2026-12-01', price: 2.5, purchaseQuantity: 1, unit: 'kg' },
    ],
  },
  {
    id: 'cat-ing-4',
    name: 'Fermento Biológico',
    defaultUnit: 'g',
    purchaseQuantity: 500,
    currentPrice: 18,
    priceHistory: [
      { id: 'ph-fb1', date: '2026-10-15', price: 16.5, purchaseQuantity: 500, unit: 'g', notes: 'Pacote 500g' },
      { id: 'ph-fb2', date: '2026-12-01', price: 18, purchaseQuantity: 500, unit: 'g', notes: 'Pacote 500g' },
    ],
    notes: 'Pacote 500g',
  },
  {
    id: 'cat-ing-5',
    name: 'Melhorador',
    defaultUnit: 'kg',
    purchaseQuantity: 1,
    currentPrice: 22,
    priceHistory: [
      { id: 'ph-m1', date: '2026-11-01', price: 22, purchaseQuantity: 1, unit: 'kg' },
    ],
  },
];

const initialCompanies: Company[] = [
  {
    id: '1',
    name: 'Padaria Doce Pão',
    type: 'PJ',
    cnpj: '12.345.678/0001-99',
    address: 'Rua das Flores, 123, São Paulo - SP',
    cep: '01234-567',
    phone: '(11)98765-4321',
    logoUrl: '/src/assets/images/bakery_brand_logo_1796113616911.jpg',
    doorSale: true,
    orderScheduling: true,
    orders: [],
    productSettings: [
      { productId: 'prod-1', buys: true, price: 0.75 },
      { productId: 'prod-2', buys: true, price: 5.50 },
    ],
    recurringOrders: [
      {
        period: 'morning',
        items: [{ productName: 'Pão Francês', quantity: 50 }],
        recurrence: { type: 'daily' },
      },
      {
        period: 'afternoon',
        items: [{ productName: 'Pão de Queijo', quantity: 20 }],
        recurrence: { type: 'daily' },
      },
    ],
  },
];

const initialSettings: SystemSettings = {
  companyName: 'Engenho do Pão',
  logoUrl: '/src/assets/images/bakery_brand_logo_1796113616911.jpg',
  address: 'Rua Principal, 123',
  phone: '(11) 99999-9999',
  email: 'contato@engenhodopao.com',
  cnpj: '00.000.000/0001-00',
};

const getOrderRecency = (order: Order): number => {
  if (order.createdAt) {
    const parsed = Date.parse(order.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const idMatch = order.id.match(/(\d{10,})/);
  if (idMatch) {
    const ts = Number(idMatch[1]);
    if (!Number.isNaN(ts)) return ts;
  }
  const dateTs = Date.parse(`${order.date.split('T')[0]}T12:00:00Z`);
  return Number.isNaN(dateTs) ? 0 : dateTs;
};

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<View>('products');
  const [companies, setCompanies] = useState<Company[]>(() => {
    const loaded = loadFromLocalStorage('companies', initialCompanies);
    return [...loaded].sort((a, b) => a.name.localeCompare(b.name));
  });
  const [products, setProducts] = useState<Product[]>(() => {
    const loaded = loadFromLocalStorage('products', initialProducts);
    return [...loaded].sort((a, b) => a.name.localeCompare(b.name));
  });
  const [recipes, setRecipes] = useState<Recipe[]>(() => {
    const loaded = loadFromLocalStorage('recipes', initialRecipes);
    return [...loaded].sort((a, b) => a.productName.localeCompare(b.productName));
  });
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => {
    const loaded = loadFromLocalStorage('ingredients', initialIngredients);
    return loaded
      .map((item) => normalizeStoredIngredient(item))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  const [users, setUsers] = useState<User[]>(() => {
    const loaded = loadFromLocalStorage<any[]>('users', buildDefaultUsers());
    return normalizeStoredUsers(loaded);
  });
  const [settings, setSettings] = useState<SystemSettings>(() =>
    loadFromLocalStorage('settings', initialSettings)
  );

  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [viewingCompanyId, setViewingCompanyId] = useState<string | null>(null);
  const [reportInitialTab, setReportInitialTab] = useState<ReportsTab>('overview');
  const [reportInitialCompanyId, setReportInitialCompanyId] = useState<string | null>(null);
  const [deletedLatestByCompany, setDeletedLatestByCompany] = useState<Record<string, boolean>>({});

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    saveToLocalStorage('companies', companies);
  }, [companies]);
  useEffect(() => {
    saveToLocalStorage('products', products);
  }, [products]);
  useEffect(() => {
    saveToLocalStorage('recipes', recipes);
  }, [recipes]);
  useEffect(() => {
    saveToLocalStorage('ingredients', ingredients);
  }, [ingredients]);
  useEffect(() => {
    saveToLocalStorage('users', users);
  }, [users]);
  useEffect(() => {
    saveToLocalStorage('settings', settings);
  }, [settings]);

  const handleConfirmAllQueue = (data: { drafts: any[]; existing: any[] }) => {
    setCompanies((prev) =>
      prev.map((c) => {
        let companyOrders = [...c.orders];

        const existingForThisCompany = data.existing.filter((e) => e.companyId === c.id);
        if (existingForThisCompany.length > 0) {
          const idsToConfirm = existingForThisCompany.map((e) => e.orderId);
          companyOrders = companyOrders.map((o) =>
            idsToConfirm.includes(o.id) ? { ...o, status: 'confirmed' as const } : o
          );
        }

        const draftsForThisCompany = data.drafts.filter((d) => d.companyId === c.id);
        if (draftsForThisCompany.length > 0) {
          const newConfirmedOrders: Order[] = draftsForThisCompany.map((d) => ({
            ...d.order,
            id: `ord-conf-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            status: 'confirmed' as const,
            items: d.order.items.map((it: any) => {
              if (it.price && it.price > 0) return it;
              const prod = products.find((p) => p.name === it.productName);
              const setting = prod
                ? c.productSettings?.find((s) => s.productId === prod.id)
                : undefined;
              const priceUnit = getSettingPriceUnit(setting, prod);
              const effectivePrice = getEffectiveOrderUnitPrice(setting, prod);
              return {
                ...it,
                price: effectivePrice,
                billedByWeight: priceUnit === 'KG',
                kgPrice: priceUnit === 'KG' ? setting?.price || 0 : undefined,
                gramsPerUnit: getProductGramsPerUnit(prod),
              };
            }),
          }));
          companyOrders = [...newConfirmedOrders, ...companyOrders];
        }

        return { ...c, orders: companyOrders };
      })
    );
  };

  const handleLogin = (identifier: string, pass: string): boolean => {
    const matched = authenticateUser(users, identifier, pass);
    if (!matched) return false;

    setCurrentUser(matched);
    setViewingCompanyId(null);
    setDeletedLatestByCompany({});

    if (matched.role === 'user') {
      const doorCompanies = companies.filter((c) => c.doorSale);
      setCurrentView('door-sales');
      setSelectedCompanyId(doorCompanies.length > 0 ? doorCompanies[0].id : null);
    } else {
      setCurrentView('products');
    }
    return true;
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setViewingCompanyId(null);
    setDeletedLatestByCompany({});
  };

  const handleSetCurrentView = (view: View) => {
    const allowedView: View = currentUser?.role === 'admin' ? view : 'door-sales';
    setCurrentView(allowedView);
    setViewingCompanyId(null);
    setReportInitialTab('overview');
    setReportInitialCompanyId(null);
    const filtered = allowedView === 'door-sales' ? companies.filter((c) => c.doorSale) : companies;
    setSelectedCompanyId(filtered.length > 0 ? filtered[0].id : null);
  };

  const handleOpenMonthlyReport = (companyId: string) => {
    if (!isAdmin) return;
    setReportInitialCompanyId(companyId);
    setReportInitialTab('monthly-closing');
    setViewingCompanyId(null);
    setCurrentView('reports');
  };

  const handleAddCompany = (newCompanyData: Omit<Company, 'id' | 'orders'>) => {
    const newCompany: Company = {
      ...newCompanyData,
      id: Date.now().toString(),
      orders: [],
      productSettings: [],
    };
    setCompanies((prev) => [...prev, newCompany].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const handleUpdateCompany = (updatedCompany: Company) => {
    setCompanies((prev) =>
      prev
        .map((c) => (c.id === updatedCompany.id ? updatedCompany : c))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  };

  const handleDeleteCompany = (companyId: string) => {
    const remaining = companies.filter((c) => c.id !== companyId);
    setCompanies(remaining);
    if (selectedCompanyId === companyId) {
      setSelectedCompanyId(remaining.length > 0 ? remaining[0].id : null);
    }
  };

  const handleAddOrder = (newOrderData: Omit<Order, 'id'>, companyId?: string): string | undefined => {
    const targetId = companyId || selectedCompanyId;
    if (!targetId) return undefined;
    if (!isAdmin && !newOrderData.isDoorSale) return undefined;

    const newOrderId = `order-manual-${Date.now()}`;
    const createdAt = new Date().toISOString();

    setCompanies((prev) =>
      prev.map((c) => {
        if (c.id === targetId) {
          const newOrder: Order = {
            ...newOrderData,
            id: newOrderId,
            status: newOrderData.status || ('pending' as const),
            createdAt,
            createdBy: currentUser?.id,
          };
          return {
            ...c,
            orders: [newOrder, ...c.orders].sort((a, b) => {
              const dateCmp = b.date.localeCompare(a.date);
              if (dateCmp !== 0) return dateCmp;
              return getOrderRecency(b) - getOrderRecency(a);
            }),
          };
        }
        return c;
      })
    );

    setDeletedLatestByCompany((prev) => ({ ...prev, [targetId]: false }));
    return newOrderId;
  };

  const handleDeleteOrder = (orderId: string, companyId?: string) => {
    const targetId = companyId || selectedCompanyId;
    if (!targetId) return;

    if (!isAdmin) {
      if (deletedLatestByCompany[targetId]) return;
      const targetCompany = companies.find((c) => c.id === targetId);
      if (!targetCompany) return;

      const doorOrders = targetCompany.orders.filter(
        (o) => o.status === 'confirmed' && !o.isBalancePaymentOnly && o.isDoorSale === true
      );
      if (doorOrders.length === 0) return;

      const latestDoorOrder = [...doorOrders].sort(
        (a, b) => getOrderRecency(b) - getOrderRecency(a)
      )[0];

      if (latestDoorOrder.id !== orderId) return;

      setDeletedLatestByCompany((prev) => ({ ...prev, [targetId]: true }));
    }

    setCompanies((prev) =>
      prev.map((c) =>
        c.id === targetId ? { ...c, orders: c.orders.filter((o) => o.id !== orderId) } : c
      )
    );
  };

  const handleUpdateOrderSignature = (
    orderId: string,
    signature: string,
    type: 'seller' | 'buyer',
    companyId?: string
  ) => {
    const targetId = companyId || selectedCompanyId;
    if (!targetId) return;
    const now = new Date().toISOString();
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? {
              ...c,
              orders: c.orders.map((o) => {
                if (o.id === orderId) {
                  if (type === 'seller') {
                    return { ...o, sellerSignature: signature, sellerSignatureTime: now };
                  }
                  return { ...o, buyerSignature: signature, buyerSignatureTime: now };
                }
                return o;
              }),
            }
          : c
      )
    );
  };

  const handleAddUser = (userData: Omit<User, 'id' | 'createdAt'>) => {
    if (!isAdmin) return;
    const newUser: User = {
      ...userData,
      id: `user-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setUsers((prev) => [...prev, newUser]);
  };

  const handleUpdateUser = (updatedUser: User) => {
    if (!isAdmin) return;
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    if (currentUser?.id === updatedUser.id) {
      setCurrentUser(updatedUser);
    }
  };

  const handleDeleteUser = (userId: string) => {
    if (!isAdmin) return;
    if (currentUser?.id === userId) return;
    setUsers((prev) => {
      const target = prev.find((u) => u.id === userId);
      if (target?.role === 'admin' && prev.filter((u) => u.role === 'admin').length <= 1) {
        return prev;
      }
      return prev.filter((u) => u.id !== userId);
    });
  };

  const renderContent = () => {
    const selectedCompany = companies.find((c) => c.id === selectedCompanyId) || null;
    const companyToView = companies.find((c) => c.id === viewingCompanyId);

    // Non-admin users strictly only see Venda na Porta (no values, delete only latest order)
    if (!isAdmin) {
      const doorCompanies = companies.filter((c) => c.doorSale);
      const safeDoorCompany =
        selectedCompany && selectedCompany.doorSale ? selectedCompany : doorCompanies[0] || null;
      return (
        <OrderManagement
          companies={doorCompanies}
          selectedCompany={safeDoorCompany}
          products={products}
          onSelectCompany={setSelectedCompanyId}
          onAddOrder={(ord) => handleAddOrder(ord, safeDoorCompany?.id)}
          onDeleteOrder={(id) => handleDeleteOrder(id, safeDoorCompany?.id)}
          onUpdateOrderSignature={(orderId, sig, type) =>
            handleUpdateOrderSignature(orderId, sig, type, safeDoorCompany?.id)
          }
          isDoorSaleMode={true}
          isRestrictedUser={true}
          canDeleteLatestOrder={
            safeDoorCompany ? !deletedLatestByCompany[safeDoorCompany.id] : false
          }
        />
      );
    }

    if (currentView === 'companies' && companyToView) {
      return (
        <CompanyDetailView
          company={companyToView}
          products={products}
          onUpdate={handleUpdateCompany}
          onUpdateProductSettings={(id, s) => {
            setCompanies((prev) =>
              prev.map((c) => (c.id === id ? { ...c, productSettings: s } : c))
            );
            try {
              const raw = localStorage.getItem('monthly_closing_overrides_v1');
              if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed[id]) {
                  Object.keys(parsed[id]).forEach((prodName) => {
                    if (parsed[id][prodName]) {
                      delete parsed[id][prodName].price;
                      delete parsed[id][prodName].pricingBasis;
                      if (Object.keys(parsed[id][prodName]).length === 0) {
                        delete parsed[id][prodName];
                      }
                    }
                  });
                  if (Object.keys(parsed[id]).length === 0) {
                    delete parsed[id];
                  }
                  localStorage.setItem('monthly_closing_overrides_v1', JSON.stringify(parsed));
                }
              }
            } catch {
              // ignore storage errors
            }
          }}
          onBack={() => setViewingCompanyId(null)}
          existingCompanies={companies}
          onOpenMonthlyReport={handleOpenMonthlyReport}
        />
      );
    }

    switch (currentView) {
      case 'companies':
        return (
          <CompanyManagement
            companies={companies}
            onAdd={handleAddCompany}
            onUpdate={handleUpdateCompany}
            onDelete={handleDeleteCompany}
            onViewCompany={setViewingCompanyId}
          />
        );
      case 'scheduled-confirmation':
        return (
          <ScheduledConfirmation
            companies={companies}
            products={products}
            recipes={recipes}
            settings={settings}
            onConfirmAllQueue={handleConfirmAllQueue}
            onDeleteOrder={handleDeleteOrder}
            onAddManualOrder={handleAddOrder}
          />
        );
      case 'scheduled-confirmation-morning':
        return (
          <ScheduledConfirmation
            companies={companies}
            products={products}
            recipes={recipes}
            settings={settings}
            onConfirmAllQueue={handleConfirmAllQueue}
            onDeleteOrder={handleDeleteOrder}
            onAddManualOrder={handleAddOrder}
            period="morning"
          />
        );
      case 'scheduled-confirmation-afternoon':
        return (
          <ScheduledConfirmation
            companies={companies}
            products={products}
            recipes={recipes}
            settings={settings}
            onConfirmAllQueue={handleConfirmAllQueue}
            onDeleteOrder={handleDeleteOrder}
            onAddManualOrder={handleAddOrder}
            period="afternoon"
          />
        );
      case 'route-settlement':
        return <RouteSettlement companies={companies} products={products} />;
      case 'manual-order':
        return (
          <OrderManagement
            companies={companies}
            selectedCompany={selectedCompany}
            products={products}
            onSelectCompany={setSelectedCompanyId}
            onAddOrder={handleAddOrder}
            onDeleteOrder={(id) => handleDeleteOrder(id)}
            onUpdateOrderSignature={handleUpdateOrderSignature}
            isDoorSaleMode={false}
            isManualLaunchMode={true}
          />
        );
      case 'orders':
        return (
          <OrderManagement
            companies={companies}
            selectedCompany={selectedCompany}
            products={products}
            onSelectCompany={setSelectedCompanyId}
            onAddOrder={handleAddOrder}
            onDeleteOrder={(id) => handleDeleteOrder(id)}
            onUpdateOrderSignature={handleUpdateOrderSignature}
            isDoorSaleMode={false}
          />
        );
      case 'door-sales':
        return (
          <OrderManagement
            companies={companies.filter((c) => c.doorSale)}
            selectedCompany={selectedCompany}
            products={products}
            onSelectCompany={setSelectedCompanyId}
            onAddOrder={handleAddOrder}
            onDeleteOrder={(id) => handleDeleteOrder(id)}
            onUpdateOrderSignature={handleUpdateOrderSignature}
            isDoorSaleMode={true}
          />
        );
      case 'products':
        return (
          <ProductManagement
            products={products}
            onAdd={(p) =>
              setProducts((prev) =>
                [...prev, { ...p, id: `prod-${Date.now()}` }].sort((a, b) =>
                  a.name.localeCompare(b.name)
                )
              )
            }
            onUpdate={(p) => {
              setProducts((prev) =>
                prev
                  .map((prod) => (prod.id === p.id ? p : prod))
                  .sort((a, b) => a.name.localeCompare(b.name))
              );
              setRecipes((prev) =>
                prev
                  .map((rec) =>
                    rec.productId === p.id ? { ...rec, productName: p.name } : rec
                  )
                  .sort((a, b) => a.productName.localeCompare(b.productName))
              );
              try {
                const raw = localStorage.getItem('monthly_closing_overrides_v1');
                if (raw) {
                  const parsed = JSON.parse(raw);
                  let changed = false;
                  Object.keys(parsed || {}).forEach((compId) => {
                    if (parsed[compId]?.[p.name]?.gramsPerUnit !== undefined) {
                      delete parsed[compId][p.name].gramsPerUnit;
                      changed = true;
                      if (Object.keys(parsed[compId][p.name]).length === 0) {
                        delete parsed[compId][p.name];
                      }
                      if (Object.keys(parsed[compId]).length === 0) {
                        delete parsed[compId];
                      }
                    }
                  });
                  if (changed) {
                    localStorage.setItem('monthly_closing_overrides_v1', JSON.stringify(parsed));
                  }
                }
              } catch {
                // ignore storage errors
              }
            }}
            onDelete={(id) => setProducts((prev) => prev.filter((p) => p.id !== id))}
          />
        );
      case 'recipes':
        return (
          <RecipeManagement
            recipes={recipes}
            products={products}
            catalogIngredients={ingredients}
            onAdd={(rec) =>
              setRecipes((prev) =>
                [...prev, { ...rec, id: `rec-${Date.now()}` }].sort((a, b) =>
                  a.productName.localeCompare(b.productName)
                )
              )
            }
            onUpdate={(rec) =>
              setRecipes((prev) =>
                prev
                  .map((item) => (item.id === rec.id ? rec : item))
                  .sort((a, b) => a.productName.localeCompare(b.productName))
              )
            }
            onDelete={(id) => setRecipes((prev) => prev.filter((item) => item.id !== id))}
          />
        );
      case 'ingredients':
        return (
          <IngredientManagement
            ingredients={ingredients}
            onAdd={(ing) =>
              setIngredients((prev) =>
                [...prev, { ...ing, id: `cat-ing-${Date.now()}` }].sort((a, b) =>
                  a.name.localeCompare(b.name)
                )
              )
            }
            onUpdate={(ing) => {
              setIngredients((prev) =>
                prev
                  .map((item) => (item.id === ing.id ? ing : item))
                  .sort((a, b) => a.name.localeCompare(b.name))
              );
              setRecipes((prev) =>
                prev.map((rec) => ({
                  ...rec,
                  ingredients: rec.ingredients.map((ri) =>
                    ri.ingredientId === ing.id ? { ...ri, name: ing.name } : ri
                  ),
                }))
              );
            }}
            onDelete={(id) => setIngredients((prev) => prev.filter((item) => item.id !== id))}
          />
        );
      case 'invoices':
        return (
          <NotaFiscal
            companies={companies}
            products={products}
            settings={settings}
            onUpdateSettings={setSettings}
          />
        );
      case 'reports':
        return (
          <Reports
            companies={companies}
            products={products}
            recipes={recipes}
            ingredients={ingredients}
            settings={settings}
            initialTab={reportInitialTab}
            initialCompanyId={reportInitialCompanyId}
          />
        );
      default:
        return null;
    }
  };

  if (!currentUser) return <LoginPage onLogin={handleLogin} />;

  const effectiveView: View = isAdmin ? currentView : 'door-sales';

  const headerInfo: Record<View, { title: string; subtitle: string }> = {
    companies: {
      title: 'Clientes',
      subtitle: 'Cadastro de empresas parceiras, tabela de preços e recorrência',
    },
    'scheduled-confirmation': {
      title: 'Produção & Recorrência',
      subtitle: 'Conferência de entregas programadas por data e turno',
    },
    'scheduled-confirmation-morning': {
      title: 'Produção — Manhã',
      subtitle: 'Pedidos agendados para o turno da manhã',
    },
    'scheduled-confirmation-afternoon': {
      title: 'Produção — Tarde',
      subtitle: 'Pedidos agendados para o turno da tarde',
    },
    'manual-order': {
      title: 'Pedido Avulso',
      subtitle: 'Lançamento imediato de pedidos no sistema',
    },
    orders: {
      title: 'Histórico de Pedidos',
      subtitle: 'Consulta de pedidos confirmados e detalhamento por cliente',
    },
    'door-sales': {
      title: 'Venda na Porta',
      subtitle: 'Lançamento rápido de balcão com coleta de assinaturas',
    },
    products: {
      title: 'Produtos',
      subtitle: 'Catálogo de itens, peso unitário e NCM',
    },
    recipes: {
      title: 'Receitas',
      subtitle: 'Ficha técnica de ingredientes e rendimento de produção por produto',
    },
    ingredients: {
      title: 'Ingredientes',
      subtitle: 'Cadastro de insumos e unidades padrão para as receitas',
    },
    invoices: {
      title: 'Nota Fiscal',
      subtitle: 'Consolidação de pedidos e geração de XML NF-e',
    },
    reports: {
      title: 'Relatórios',
      subtitle: 'Indicadores de faturamento, volume de produção e clientes',
    },
    'route-settlement': {
      title: 'Acerto de Rota',
      subtitle: 'Consolidado diário de entregas por cliente de rota',
    },
  };

  const showTopHeader = !(effectiveView === 'companies' && viewingCompanyId);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 print:block print:min-h-0 print:bg-white">
      <div className="no-print">
        <Sidebar
          currentView={effectiveView}
          setCurrentView={handleSetCurrentView}
          onLogout={handleLogout}
          settings={settings}
          onUpdateSettings={(next) => {
            if (isAdmin) setSettings(next);
          }}
          users={users}
          currentUser={currentUser}
          onAddUser={handleAddUser}
          onUpdateUser={handleUpdateUser}
          onDeleteUser={handleDeleteUser}
        />
      </div>

      <div className="flex-1 flex flex-col min-w-0 print:block">
        {showTopHeader && (
          <header className="bg-white border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 py-4 no-print sticky top-0 z-10">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 pl-11 md:pl-0">
              <div className="min-w-0">
                <h1 className="text-lg font-display font-semibold text-slate-900 truncate">
                  {headerInfo[effectiveView].title}
                </h1>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {headerInfo[effectiveView].subtitle}
                </p>
              </div>
              <div className="hidden sm:block text-right shrink-0">
                <span className="text-xs text-slate-400">
                  {currentUser.name} · {isAdmin ? 'Administrador' : 'Usuário'}
                </span>
              </div>
            </div>
          </header>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 print:p-0 print:block">
          <div className="max-w-6xl mx-auto print:max-w-none print:m-0">{renderContent()}</div>
        </main>
      </div>
    </div>
  );
};

export default App;
