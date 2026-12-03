import React, { useState, useEffect } from 'react';
import { RecurringOrderConfig, Product, RecurrenceType } from '../types';
import Card from './common/Card';
import Button from './common/Button';
import {
  TrashIcon,
  PlusIcon,
  CalendarDaysIcon,
  SunIcon,
  MoonIcon,
  ExclamationCircleIcon,
} from './Icons';

interface RecurringOrderConfigProps {
  recurringOrders?: RecurringOrderConfig[];
  companyName: string;
  availableProducts: Product[];
  onUpdate: (newOrders: RecurringOrderConfig[]) => void;
}

const RecurringOrderConfigComponent: React.FC<RecurringOrderConfigProps> = ({
  recurringOrders,
  companyName,
  availableProducts,
  onUpdate,
}) => {
  const [morningConfig, setMorningConfig] = useState<RecurringOrderConfig>({
    period: 'morning',
    items: [],
    recurrence: { type: 'daily', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
  });

  const [afternoonConfig, setAfternoonConfig] = useState<RecurringOrderConfig>({
    period: 'afternoon',
    items: [],
    recurrence: { type: 'daily', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
  });

  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const morning = recurringOrders?.find((o) => o.period === 'morning');
    const afternoon = recurringOrders?.find((o) => o.period === 'afternoon');

    if (morning) setMorningConfig(morning);
    else
      setMorningConfig({
        period: 'morning',
        items: [],
        recurrence: { type: 'daily', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
      });

    if (afternoon) setAfternoonConfig(afternoon);
    else
      setAfternoonConfig({
        period: 'afternoon',
        items: [],
        recurrence: { type: 'daily', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
      });

    setHasChanges(false);
  }, [recurringOrders]);

  const handleAddItem = (period: 'morning' | 'afternoon') => {
    if (period === 'morning') {
      setMorningConfig((prev) => ({
        ...prev,
        items: [...prev.items, { productName: '', quantity: 1 }],
      }));
    } else {
      setAfternoonConfig((prev) => ({
        ...prev,
        items: [...prev.items, { productName: '', quantity: 1 }],
      }));
    }
    setHasChanges(true);
  };

  const handleRemoveItem = (period: 'morning' | 'afternoon', index: number) => {
    if (period === 'morning') {
      setMorningConfig((prev) => ({
        ...prev,
        items: prev.items.filter((_, i) => i !== index),
      }));
    } else {
      setAfternoonConfig((prev) => ({
        ...prev,
        items: prev.items.filter((_, i) => i !== index),
      }));
    }
    setHasChanges(true);
  };

  const handleItemChange = (
    period: 'morning' | 'afternoon',
    index: number,
    field: 'productName' | 'quantity',
    value: string | number
  ) => {
    const updateFn = (prev: RecurringOrderConfig) => {
      const newItems = prev.items.map((item, i) => {
        if (i === index) {
          if (field === 'quantity') {
            const val = Number(value);
            return { ...item, quantity: isNaN(val) || val < 1 ? 1 : val };
          }
          return { ...item, productName: value as string };
        }
        return item;
      });
      return { ...prev, items: newItems };
    };

    if (period === 'morning') setMorningConfig(updateFn);
    else setAfternoonConfig(updateFn);
    setHasChanges(true);
  };

  const handleRecurrenceTypeChange = (
    period: 'morning' | 'afternoon',
    type: RecurrenceType
  ) => {
    const updateFn = (prev: RecurringOrderConfig) => {
      let days = prev.recurrence.daysOfWeek || [0, 1, 2, 3, 4, 5, 6];
      if (type === 'daily') days = [0, 1, 2, 3, 4, 5, 6];
      else if (type === 'weekdays') days = [1, 2, 3, 4, 5];
      return { ...prev, recurrence: { ...prev.recurrence, type, daysOfWeek: days } };
    };

    if (period === 'morning') setMorningConfig(updateFn);
    else setAfternoonConfig(updateFn);
    setHasChanges(true);
  };

  const toggleDay = (period: 'morning' | 'afternoon', day: number) => {
    const updateFn = (prev: RecurringOrderConfig) => {
      if (prev.recurrence.type !== 'custom') return prev;
      const currentDays = prev.recurrence.daysOfWeek || [];
      const newDays = currentDays.includes(day)
        ? currentDays.filter((d) => d !== day)
        : [...currentDays, day].sort();
      return { ...prev, recurrence: { ...prev.recurrence, daysOfWeek: newDays } };
    };

    if (period === 'morning') setMorningConfig(updateFn);
    else setAfternoonConfig(updateFn);
    setHasChanges(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalOrders: RecurringOrderConfig[] = [];

    const validMorningItems = morningConfig.items.filter((it) => it.productName !== '');
    if (validMorningItems.length > 0) {
      finalOrders.push({ ...morningConfig, items: validMorningItems });
    }

    const validAfternoonItems = afternoonConfig.items.filter((it) => it.productName !== '');
    if (validAfternoonItems.length > 0) {
      finalOrders.push({ ...afternoonConfig, items: validAfternoonItems });
    }

    onUpdate(finalOrders);
    setHasChanges(false);
  };

  const handleCancel = () => {
    const morning = recurringOrders?.find((o) => o.period === 'morning');
    const afternoon = recurringOrders?.find((o) => o.period === 'afternoon');

    if (morning) setMorningConfig(morning);
    else
      setMorningConfig({
        period: 'morning',
        items: [],
        recurrence: { type: 'daily', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
      });

    if (afternoon) setAfternoonConfig(afternoon);
    else
      setAfternoonConfig({
        period: 'afternoon',
        items: [],
        recurrence: { type: 'daily', daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
      });

    setHasChanges(false);
  };

  const daysLabels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const fullDaysLabels = [
    'Domingo',
    'Segunda',
    'Terça',
    'Quarta',
    'Quinta',
    'Sexta',
    'Sábado',
  ];

  const renderPeriodConfig = (period: 'morning' | 'afternoon') => {
    const config = period === 'morning' ? morningConfig : afternoonConfig;
    const isMorning = period === 'morning';
    const Icon = isMorning ? SunIcon : MoonIcon;

    return (
      <div className="bg-slate-50/70 p-5 rounded-xl border border-slate-200/80 space-y-5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200/70">
          <div
            className={`p-2 rounded-lg ${
              isMorning ? 'bg-amber-50 text-amber-600' : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-display font-semibold text-slate-900">
              {isMorning ? 'Turno da Manhã' : 'Turno da Tarde'}
            </h4>
            <p className="text-xs text-slate-500">
              {config.items.length} item(ns) configurado(s)
            </p>
          </div>
        </div>

        {/* Items */}
        <div className="space-y-2.5">
          {config.items.map((item, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Produto
                </label>
                <select
                  value={item.productName}
                  onChange={(e) =>
                    handleItemChange(period, index, 'productName', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                >
                  <option value="" disabled>
                    Escolha o produto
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
                  value={isNaN(item.quantity) ? '' : item.quantity}
                  onChange={(e) =>
                    handleItemChange(period, index, 'quantity', e.target.value)
                  }
                  className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-center text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemoveItem(period, index)}
                className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                title="Remover item"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={() => handleAddItem(period)}
            className="flex items-center justify-center gap-1.5 w-full py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-white hover:border-orange-400 hover:text-orange-600 transition-colors cursor-pointer"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Adicionar Produto
          </button>
        </div>

        {/* Frequency */}
        <div className="pt-3 border-t border-slate-200/70">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-2.5">
            <CalendarDaysIcon className="h-4 w-4 text-slate-400" />
            Frequência de entrega
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['daily', 'weekdays', 'custom'] as RecurrenceType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleRecurrenceTypeChange(period, type)}
                className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  config.recurrence.type === type
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {type === 'daily' ? 'Diário' : type === 'weekdays' ? 'Seg a Sex' : 'Personalizado'}
              </button>
            ))}
          </div>

          <div
            className={`mt-3 p-3 bg-white border border-slate-200 rounded-lg transition-opacity ${
              config.recurrence.type === 'custom'
                ? 'opacity-100'
                : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="flex justify-center gap-1.5">
              {daysLabels.map((label, index) => {
                const active = config.recurrence.daysOfWeek?.includes(index);
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => toggleDay(period, index)}
                    title={fullDaysLabels[index]}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center font-medium text-xs transition-colors border cursor-pointer ${
                      active
                        ? 'bg-orange-600 border-orange-600 text-white'
                        : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Card className="p-6">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="pb-4 border-b border-slate-100">
          <h3 className="text-sm font-display font-semibold text-slate-900">
            Pedidos Recorrentes
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure os itens e os dias da semana para geração automática de previsões de{' '}
            {companyName}.
          </p>
          {availableProducts.length === 0 && (
            <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-xs font-medium text-amber-800">
              <ExclamationCircleIcon className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Nenhum produto habilitado. Ative os produtos na aba "Tabela de Preços" primeiro.
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {renderPeriodConfig('morning')}
          {renderPeriodConfig('afternoon')}
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={handleCancel}
            disabled={!hasChanges}
          >
            Descartar Alterações
          </Button>
          <Button type="submit" disabled={!hasChanges}>
            Salvar Configuração
          </Button>
        </div>
      </form>
    </Card>
  );
};

export default RecurringOrderConfigComponent;
