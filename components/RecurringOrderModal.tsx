import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { OrderItem, Product } from '../types';
import Button from './common/Button';
import {
  TrashIcon,
  PlusIcon,
  XMarkIcon,
  CalendarDaysIcon,
  SunIcon,
  ArrowPathIcon,
  UsersIcon,
  Cog6ToothIcon,
} from './Icons';

type RecurrenceType = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | 'custom';

interface RecurrenceRule {
  type: RecurrenceType;
  interval?: number;
}

interface RecurringOrderModalProps {
  availableProducts: Product[];
  onSave: (data: { items: Omit<OrderItem, 'id' | 'price'>[]; recurrence: RecurrenceRule }) => void;
  onClose: () => void;
}

const RecurringOrderModal: React.FC<RecurringOrderModalProps> = ({
  availableProducts,
  onSave,
  onClose,
}) => {
  const [items, setItems] = useState<Omit<OrderItem, 'id' | 'price'>[]>([
    { productName: '', quantity: 1 },
  ]);
  const [recurrence, setRecurrence] = useState<RecurrenceRule>({ type: 'daily', interval: 1 });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleItemChange = (
    index: number,
    field: 'productName' | 'quantity',
    value: string | number
  ) => {
    const newItems = [...items];
    if (field === 'quantity') {
      newItems[index][field] = Number(value) < 1 ? 1 : Number(value);
    } else {
      newItems[index][field] = value as string;
    }
    setItems(newItems);
  };

  const addItem = () => setItems([...items, { productName: '', quantity: 1 }]);
  const removeItem = (index: number) => setItems(items.filter((_, i) => i !== index));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items
      .filter((item) => item.productName.trim() !== '' && item.quantity > 0)
      .map((item) => ({ ...item, id: `item-${Date.now()}-${Math.random()}` }));
    if (validItems.length === 0) {
      setErrorMsg('Adicione pelo menos um item ao pedido.');
      return;
    }
    onSave({ items: validItems, recurrence });
  };

  const recurrenceOptions: {
    id: RecurrenceType;
    label: string;
    icon: React.ReactElement<React.SVGProps<SVGSVGElement>>;
  }[] = [
    { id: 'daily', label: 'Diariamente', icon: <CalendarDaysIcon className="h-4 w-4" /> },
    { id: 'weekdays', label: 'Dias úteis', icon: <UsersIcon className="h-4 w-4" /> },
    { id: 'weekly', label: 'Semanalmente', icon: <ArrowPathIcon className="h-4 w-4" /> },
    { id: 'monthly', label: 'Mensalmente', icon: <CalendarDaysIcon className="h-4 w-4" /> },
    { id: 'yearly', label: 'Anualmente', icon: <SunIcon className="h-4 w-4" /> },
    { id: 'custom', label: 'Personalizar', icon: <Cog6ToothIcon className="h-4 w-4" /> },
  ];

  return createPortal(
    <div
      className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-900">
              Definir Pedido Recorrente
            </h3>
            <p className="text-xs text-slate-500">
              Configure a geração automática deste pedido.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col flex-grow overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2 rounded-lg text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <h4 className="text-xs font-medium text-slate-600 mb-2">Itens do Pedido</h4>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {items.map((item, index) => (
                <div
                  key={index}
                  className="flex items-end gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200/70"
                >
                  <div className="flex-grow">
                    <label
                      htmlFor={`recurring-product-select-${index}`}
                      className="block text-[11px] font-medium text-slate-500 mb-1"
                    >
                      Produto
                    </label>
                    <select
                      id={`recurring-product-select-${index}`}
                      value={item.productName}
                      onChange={(e) => handleItemChange(index, 'productName', e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500"
                    >
                      <option value="" disabled>
                        Selecione um produto
                      </option>
                      {availableProducts.map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="w-20">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Qtd
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={item.quantity}
                      onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                      required
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-center text-slate-900 outline-none focus:border-orange-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    aria-label="Remover Item"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addItem}
              className="mt-2 flex items-center justify-center gap-1.5 w-full py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-orange-600 transition-colors cursor-pointer"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              Adicionar Item
            </button>
          </div>

          <div>
            <h4 className="text-xs font-medium text-slate-600 mb-2">Frequência</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {recurrenceOptions.map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setRecurrence({ type: opt.id, interval: 1 })}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    recurrence.type === opt.id
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>

            {recurrence.type === 'custom' && (
              <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <span>Repetir a cada</span>
                  <input
                    type="number"
                    min="1"
                    value={recurrence.interval}
                    onChange={(e) =>
                      setRecurrence((r) => ({ ...r, interval: parseInt(e.target.value) || 1 }))
                    }
                    className="w-16 px-2.5 py-1 bg-white border border-slate-200 rounded-md text-xs font-mono text-center text-slate-900 outline-none focus:border-orange-500"
                  />
                  <span>dias.</span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Salvar</Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default RecurringOrderModal;