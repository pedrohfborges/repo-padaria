import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import SignatureCanvas from 'react-signature-canvas';
import {
  Company,
  CompanyProductSetting,
  Order,
  OrderItem,
  Product,
  RecurringOrderConfig,
} from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  getEffectiveOrderUnitPrice,
  getProductGramsPerUnit,
  getSettingPriceUnit,
} from '../src/lib/pricing';
import { getLocalDateString } from '../src/services/orderService';
import {
  TrashIcon,
  XMarkIcon,
  PlusIcon,
  CheckCircleIcon,
  EyeIcon,
  ShoppingBagIcon,
} from './Icons';

const ViewSignatureModal: React.FC<{
  sellerSignature?: string;
  sellerTime?: string;
  buyerSignature?: string;
  buyerTime?: string;
  onClose: () => void;
}> = ({ sellerSignature, sellerTime, buyerSignature, buyerTime, onClose }) =>
  createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
        <h3 className="text-base font-bold text-slate-900 mb-4">
          Assinaturas Coletadas
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {sellerSignature && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-500 uppercase">
                Vendedor
              </h4>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col items-center justify-center min-h-[120px]">
                <img
                  src={sellerSignature}
                  alt="Assinatura Vendedor"
                  className="max-h-24"
                />
                <p className="text-[11px] text-slate-500 mt-2">
                  {sellerTime ? new Date(sellerTime).toLocaleString('pt-BR') : '-'}
                </p>
              </div>
            </div>
          )}

          {buyerSignature && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-500 uppercase">
                Comprador
              </h4>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-col items-center justify-center min-h-[120px]">
                <img
                  src={buyerSignature}
                  alt="Assinatura Comprador"
                  className="max-h-24"
                />
                <p className="text-[11px] text-slate-500 mt-2">
                  {buyerTime ? new Date(buyerTime).toLocaleString('pt-BR') : '-'}
                </p>
              </div>
            </div>
          )}
        </div>

        <Button onClick={onClose} className="w-full mt-5">
          Fechar
        </Button>
      </div>
    </div>,
    document.body
  );

const SignatureModal: React.FC<{
  title: string;
  onSave: (signature: string) => void;
  onClose: () => void;
}> = ({ title, onSave, onClose }) => {
  const sigRef = useRef<SignatureCanvas>(null);

  const handleSave = () => {
    if (!sigRef.current || sigRef.current.isEmpty()) return;
    onSave(sigRef.current.toDataURL('image/png'));
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="border border-slate-200 rounded-xl bg-slate-50 mb-4 overflow-hidden">
          <SignatureCanvas
            ref={sigRef}
            penColor="#0f172a"
            canvasProps={{
              width: 420,
              height: 190,
              className: 'w-full h-44 bg-white cursor-crosshair touch-none',
            }}
          />
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => sigRef.current?.clear()}
            className="flex-1"
          >
            Limpar
          </Button>
          <Button type="button" onClick={handleSave} className="flex-1">
            Confirmar Assinatura
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const AddOrderModal: React.FC<{
  products: Product[];
  companySettings: CompanyProductSetting[];
  recurringOrders?: RecurringOrderConfig[];
  onSave: (items: Omit<OrderItem, 'id'>[], date: string, period: 'morning' | 'afternoon') => void;
  onClose: () => void;
  isDoorSaleMode?: boolean;
}> = ({
  products,
  companySettings,
  recurringOrders,
  onSave,
  onClose,
  isDoorSaleMode,
}) => {
  const [date, setDate] = useState(getLocalDateString(0));
  const [period, setPeriod] = useState<'morning' | 'afternoon'>('morning');
  const [items, setItems] = useState<{ productName: string; quantity: number }[]>([
    { productName: '', quantity: 10 },
  ]);

  const validProducts = products.filter((p) => {
    const setting = companySettings.find((s) => s.productId === p.id);
    return setting?.buys && setting.price > 0;
  });

  const getItemUnitPrice = (productName: string) => {
    const product = products.find((p) => p.name === productName);
    const setting = companySettings.find((s) => s.productId === product?.id);
    return getEffectiveOrderUnitPrice(setting, product);
  };

  const handleLoadRecurring = (p: 'morning' | 'afternoon') => {
    const found = recurringOrders?.find((r) => r.period === p);
    if (found && found.items.length > 0) {
      setPeriod(p);
      setItems(found.items.map((it) => ({ productName: it.productName, quantity: it.quantity })));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mapped: Omit<OrderItem, 'id'>[] = items
      .filter((it) => it.productName !== '' && it.quantity > 0)
      .map((it) => {
        const product = products.find((p) => p.name === it.productName);
        const setting = companySettings.find((s) => s.productId === product?.id);
        const unitPrice = getEffectiveOrderUnitPrice(setting, product);
        const priceUnit = getSettingPriceUnit(setting, product);
        const grams = getProductGramsPerUnit(product);

        return {
          productName: it.productName,
          quantity: it.quantity,
          price: Number(unitPrice.toFixed(4)),
          billedByWeight: priceUnit === 'KG',
          kgPrice: priceUnit === 'KG' ? setting?.price || 0 : undefined,
          gramsPerUnit: grams,
        };
      });

    if (mapped.length === 0) return;
    onSave(mapped, date, period);
  };

  const totalOrder = items.reduce(
    (acc, it) => acc + it.quantity * getItemUnitPrice(it.productName),
    0
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            {isDoorSaleMode ? 'Novo Lançamento — Venda na Porta' : 'Novo Pedido'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Data
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Turno
              </label>
              <select
                value={period}
                onChange={(e) =>
                  setPeriod(e.target.value as 'morning' | 'afternoon')
                }
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-orange-500"
              >
                <option value="morning">Manhã</option>
                <option value="afternoon">Tarde</option>
              </select>
            </div>
          </div>

          {validProducts.length === 0 ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
              Este cliente não possui produtos com preços cadastrados na Tabela de Preços.
            </div>
          ) : (
            <>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {items.map((item, idx) => {
                  const unitPrice = getItemUnitPrice(item.productName);
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80"
                    >
                      <select
                        value={item.productName}
                        onChange={(e) => {
                          const copy = [...items];
                          copy[idx].productName = e.target.value;
                          setItems(copy);
                        }}
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-orange-500"
                      >
                        <option value="">Selecione...</option>
                        {validProducts.map((p) => (
                          <option key={p.id} value={p.name}>
                            {p.name}
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => {
                          const copy = [...items];
                          copy[idx].quantity = Math.max(
                            1,
                            Number(e.target.value) || 1
                          );
                          setItems(copy);
                        }}
                        className="w-20 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono text-right outline-none focus:border-orange-500"
                      />

                      {!isDoorSaleMode && (
                        <span className="w-24 text-right text-xs font-mono font-semibold text-slate-700">
                          {(item.quantity * unitPrice).toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setItems(items.filter((_, i) => i !== idx))
                        }
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setItems([...items, { productName: '', quantity: 10 }])
                  }
                  className="px-3 py-1.5 text-xs font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-lg cursor-pointer"
                >
                  + Adicionar Item
                </button>
                {recurringOrders?.some((r) => r.period === 'morning') && (
                  <button
                    type="button"
                    onClick={() => handleLoadRecurring('morning')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Carregar Recorrência Manhã
                  </button>
                )}
                {recurringOrders?.some((r) => r.period === 'afternoon') && (
                  <button
                    type="button"
                    onClick={() => handleLoadRecurring('afternoon')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Carregar Recorrência Tarde
                  </button>
                )}
              </div>

              {!isDoorSaleMode && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-slate-600">
                    Total do Pedido
                  </span>
                  <span className="text-base font-bold font-mono tabular-nums text-orange-600">
                    {totalOrder.toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                    })}
                  </span>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            {validProducts.length > 0 && (
              <Button type="submit">Lançar Pedido</Button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

interface OrderManagementProps {
  companies: Company[];
  selectedCompany: Company | null;
  products: Product[];
  onSelectCompany: (companyId: string) => void;
  onAddOrder: (order: Omit<Order, 'id'>) => void;
  onDeleteOrder: (orderId: string) => void;
  onUpdateOrderSignature?: (
    orderId: string,
    signature: string,
    type: 'seller' | 'buyer'
  ) => void;
  isDoorSaleMode?: boolean;
  isManualLaunchMode?: boolean;
}

const OrderManagement: React.FC<OrderManagementProps> = ({
  companies,
  selectedCompany,
  products,
  onSelectCompany,
  onAddOrder,
  onDeleteOrder,
  onUpdateOrderSignature,
  isDoorSaleMode = false,
  isManualLaunchMode = false,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [sigCollection, setSigCollection] = useState<{
    orderId: string;
    type: 'seller' | 'buyer';
  } | null>(null);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredCompanies = isDoorSaleMode
    ? companies.filter((c) => c.doorSale)
    : companies;

  const handleCompanySelect = (id: string) => {
    const company = companies.find((c) => c.id === id);
    if (company && (isDoorSaleMode || isManualLaunchMode)) {
      const hasValidProducts = company.productSettings?.some(
        (s) => s.buys && s.price > 0
      );
      if (!hasValidProducts) {
        setErrorMsg(
          'Este cliente não possui produtos com valores cadastrados na Tabela de Preços.'
        );
        onSelectCompany('');
        return;
      }
    }
    setErrorMsg(null);
    onSelectCompany(id);
  };

  const handleSaveOrder = (
    items: Omit<OrderItem, 'id'>[],
    date: string,
    period: 'morning' | 'afternoon'
  ) => {
    if (items.length === 0) return;
    onAddOrder({
      date,
      period,
      items: items.map((it, idx) => ({
        ...it,
        id: `item-${Date.now()}-${idx}`,
      })),
      status: 'confirmed',
      isDoorSale: isDoorSaleMode,
    });
    setIsAdding(false);
  };

  const sortedOrders =
    selectedCompany?.orders
      .filter((o) => {
        if (o.status !== 'confirmed') return false;
        if (isDoorSaleMode) return o.isDoorSale === true;
        if (isManualLaunchMode) return !o.isDoorSale;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date)) || [];

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isDoorSaleMode
              ? 'Venda na Porta'
              : isManualLaunchMode
              ? 'Lançamento Manual'
              : 'Histórico de Pedidos'}
          </h2>
          <p className="text-sm text-slate-500">
            {isDoorSaleMode
              ? 'Registre entregas na porta com coleta de assinatura do vendedor e comprador.'
              : 'Consulte pedidos confirmados ou lance um novo pedido para o cliente.'}
          </p>
        </div>

        {selectedCompany && (
          <Button onClick={() => setIsAdding(true)}>
            {isDoorSaleMode ? (
              <ShoppingBagIcon className="h-4 w-4" />
            ) : (
              <PlusIcon className="h-4 w-4" />
            )}
            Lançar Pedido
          </Button>
        )}
      </div>

      <Card className="p-4">
        <div className="max-w-md">
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Selecionar Cliente
          </label>
          <select
            value={selectedCompany?.id || ''}
            onChange={(e) => handleCompanySelect(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 cursor-pointer"
          >
            <option value="">-- Selecione um cliente --</option>
            {filteredCompanies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {errorMsg && <p className="mt-1.5 text-xs text-red-600">{errorMsg}</p>}
        </div>
      </Card>

      {selectedCompany ? (
        sortedOrders.length > 0 ? (
          <div className="space-y-3">
            {sortedOrders.map((order) => {
              const total = order.items.reduce(
                (acc, it) => acc + it.quantity * (it.price || 0),
                0
              );

              return (
                <Card key={order.id} className="p-5">
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {new Date(order.date + 'T12:00:00Z').toLocaleDateString(
                          'pt-BR',
                          { day: '2-digit', month: 'long', year: 'numeric' }
                        )}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {order.period === 'afternoon' ? 'Turno da Tarde' : 'Turno da Manhã'}
                        {order.isDoorSale ? ' · Venda na Porta' : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteOrder(order.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Excluir pedido"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-col md:flex-row gap-4">
                    <div className="flex-1 bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
                      {order.items.map((it, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between text-sm"
                        >
                          <div>
                            <span className="font-medium text-slate-900">
                              {it.productName}
                            </span>
                            <span className="ml-2 text-xs text-slate-500 font-mono">
                              {it.quantity} un
                              {!isDoorSaleMode &&
                                (it.billedByWeight && it.kgPrice
                                  ? ` (${(((it.quantity * (it.gramsPerUnit || 50)) / 1000)).toFixed(3)} kg × ${it.kgPrice.toLocaleString('pt-BR', {
                                      style: 'currency',
                                      currency: 'BRL',
                                    })}/kg)`
                                  : ` × ${(it.price || 0).toLocaleString('pt-BR', {
                                      style: 'currency',
                                      currency: 'BRL',
                                    })}`)}
                            </span>
                          </div>
                          {!isDoorSaleMode && (
                            <span className="font-mono font-semibold text-slate-900">
                              {(it.quantity * (it.price || 0)).toLocaleString(
                                'pt-BR',
                                { style: 'currency', currency: 'BRL' }
                              )}
                            </span>
                          )}
                        </div>
                      ))}

                      {!isDoorSaleMode && (
                        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm font-bold">
                          <span className="text-slate-700">Total do Pedido</span>
                          <span className="font-mono text-orange-600">
                            {total.toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            })}
                          </span>
                        </div>
                      )}
                    </div>

                    {isDoorSaleMode && (
                      <div className="w-full md:w-64 space-y-2">
                        {(
                          [
                            {
                              type: 'seller' as const,
                              label: 'Vendedor',
                              sig: order.sellerSignature,
                              time: order.sellerSignatureTime,
                            },
                            {
                              type: 'buyer' as const,
                              label: 'Comprador',
                              sig: order.buyerSignature,
                              time: order.buyerSignatureTime,
                            },
                          ] as const
                        ).map((slot) => (
                          <div
                            key={slot.type}
                            className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <div>
                              <p className="text-xs font-semibold text-slate-700">
                                {slot.label}
                              </p>
                              {slot.sig ? (
                                <p className="text-[11px] text-emerald-700 flex items-center gap-1 mt-0.5">
                                  <CheckCircleIcon className="h-3.5 w-3.5" />
                                  {slot.time
                                    ? new Date(slot.time).toLocaleTimeString('pt-BR', {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })
                                    : 'Assinado'}
                                </p>
                              ) : (
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  Pendente
                                </p>
                              )}
                            </div>

                            {!slot.sig ? (
                              <Button
                                className="px-2.5 py-1 text-xs"
                                onClick={() =>
                                  setSigCollection({
                                    orderId: order.id,
                                    type: slot.type,
                                  })
                                }
                              >
                                Assinar
                              </Button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setViewingOrder(order)}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                                title="Visualizar assinatura"
                              >
                                <EyeIcon className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="p-10 text-center">
            <p className="text-sm text-slate-500">
              Nenhum pedido confirmado encontrado para este cliente.
            </p>
          </Card>
        )
      ) : (
        <Card className="p-12 text-center border-dashed">
          <p className="text-sm text-slate-400">
            Selecione um cliente acima para visualizar ou lançar pedidos.
          </p>
        </Card>
      )}

      {isAdding && selectedCompany && (
        <AddOrderModal
          products={products}
          companySettings={selectedCompany.productSettings || []}
          recurringOrders={selectedCompany.recurringOrders}
          onSave={handleSaveOrder}
          onClose={() => setIsAdding(false)}
          isDoorSaleMode={isDoorSaleMode}
        />
      )}

      {sigCollection && (
        <SignatureModal
          title={
            sigCollection.type === 'seller'
              ? 'Assinatura do Vendedor'
              : 'Assinatura do Comprador'
          }
          onSave={(sig) => {
            onUpdateOrderSignature?.(
              sigCollection.orderId,
              sig,
              sigCollection.type
            );
            setSigCollection(null);
          }}
          onClose={() => setSigCollection(null)}
        />
      )}

      {viewingOrder && (
        <ViewSignatureModal
          sellerSignature={viewingOrder.sellerSignature}
          sellerTime={viewingOrder.sellerSignatureTime}
          buyerSignature={viewingOrder.buyerSignature}
          buyerTime={viewingOrder.buyerSignatureTime}
          onClose={() => setViewingOrder(null)}
        />
      )}
    </div>
  );
};

export default OrderManagement;
