import React, { useState, useEffect } from 'react';
import { Company, Product, RecurringOrderConfig, RecurrenceType } from '../types';
import Button from './common/Button';
import { PlusIcon, TrashIcon, SunIcon, MoonIcon, CheckIcon } from './Icons';

interface RecurringOrderConfigProps {
  company: Company;
  products: Product[];
  onSave: (recurringOrders: RecurringOrderConfig[]) => void;
}

const WEEK_DAYS = [
  { value: 0, label: 'Dom' },
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
];

const RecurringOrderConfigPanel: React.FC<RecurringOrderConfigProps> = ({
  company,
  products,
  onSave,
}) => {
  const [configs, setConfigs] = useState<RecurringOrderConfig[]>(
    company.recurringOrders || []
  );
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    setConfigs(company.recurringOrders || []);
  }, [company.id, company.recurringOrders]);

  const availableProducts = products.filter((p) => {
    const setting = company.productSettings?.find((s) => s.productId === p.id);
    if (!company.productSettings || company.productSettings.length === 0) return true;
    return setting?.buys && (setting?.price || 0) > 0;
  });

  const getShiftConfig = (period: 'morning' | 'afternoon'): RecurringOrderConfig => {
    return (
      configs.find((c) => c.period === period) || {
        period,
        items: [],
        recurrence: { type: 'daily', daysOfWeek: [1, 2, 3, 4, 5] },
      }
    );
  };

  const updateShiftConfig = (
    period: 'morning' | 'afternoon',
    updater: (prev: RecurringOrderConfig) => RecurringOrderConfig
  ) => {
    setConfigs((prev) => {
      const existing = prev.find((c) => c.period === period) || {
        period,
        items: [],
        recurrence: { type: 'daily' as RecurrenceType, daysOfWeek: [1, 2, 3, 4, 5] },
      };
      const updated = updater(existing);
      const others = prev.filter((c) => c.period !== period);
      return [...others, updated];
    });
  };

  const handleSave = () => {
    const cleaned = configs.filter((c) => c.items.length > 0);
    onSave(cleaned);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2200);
  };

  const renderShiftSection = (period: 'morning' | 'afternoon') => {
    const config = getShiftConfig(period);
    const isMorning = period === 'morning';

    return (
      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {isMorning ? (
              <SunIcon className="h-5 w-5 text-amber-500" />
            ) : (
              <MoonIcon className="h-5 w-5 text-indigo-500" />
            )}
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {isMorning ? 'Turno da Manhã' : 'Turno da Tarde'}
              </h4>
              <p className="text-xs text-slate-500">
                Itens e frequência programados automaticamente na fila
              </p>
            </div>
          </div>

          <select
            value={config.recurrence.type}
            onChange={(e) => {
              const type = e.target.value as RecurrenceType;
              updateShiftConfig(period, (prev) => ({
                ...prev,
                recurrence: {
                  ...prev.recurrence,
                  type,
                  daysOfWeek:
                    type === 'custom'
                      ? prev.recurrence.daysOfWeek || [1, 2, 3, 4, 5]
                      : undefined,
                },
              }));
            }}
            className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none focus:border-orange-500 cursor-pointer"
          >
            <option value="daily">Todos os dias</option>
            <option value="weekdays">Segunda a Sexta</option>
            <option value="custom">Dias específicos</option>
          </select>
        </div>

        <div className="p-5 space-y-4">
          {config.recurrence.type === 'custom' && (
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS.map((day) => {
                const selected = config.recurrence.daysOfWeek?.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => {
                      updateShiftConfig(period, (prev) => {
                        const current = prev.recurrence.daysOfWeek || [];
                        const next = current.includes(day.value)
                          ? current.filter((d) => d !== day.value)
                          : [...current, day.value].sort();
                        return {
                          ...prev,
                          recurrence: { ...prev.recurrence, daysOfWeek: next },
                        };
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          )}

          {config.items.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              Nenhum produto recorrente configurado para este turno.
            </p>
          ) : (
            <div className="space-y-2">
              {config.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80"
                >
                  <select
                    value={item.productName}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateShiftConfig(period, (prev) => {
                        const items = [...prev.items];
                        items[idx] = { ...items[idx], productName: val };
                        return { ...prev, items };
                      });
                    }}
                    className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 outline-none focus:border-orange-500"
                  >
                    <option value="">Selecione um produto...</option>
                    {availableProducts.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <div className="w-28">
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value) || 1);
                        updateShiftConfig(period, (prev) => {
                          const items = [...prev.items];
                          items[idx] = { ...items[idx], quantity: qty };
                          return { ...prev, items };
                        });
                      }}
                      className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-right text-slate-900 outline-none focus:border-orange-500"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      updateShiftConfig(period, (prev) => ({
                        ...prev,
                        items: prev.items.filter((_, i) => i !== idx),
                      }));
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const defaultProd = availableProducts[0]?.name || products[0]?.name || '';
              updateShiftConfig(period, (prev) => ({
                ...prev,
                items: [...prev.items, { productName: defaultProd, quantity: 10 }],
              }));
            }}
            disabled={availableProducts.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Adicionar item ao turno
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {availableProducts.length === 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Configure ao menos um produto com preço na aba <strong>Tabela de Preços</strong> para montar a recorrência.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderShiftSection('morning')}
        {renderShiftSection('afternoon')}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {savedFeedback && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CheckIcon className="h-4 w-4" />
            Recorrência salva!
          </span>
        )}
        <Button onClick={handleSave}>Salvar Recorrência</Button>
      </div>
    </div>
  );
};

export default RecurringOrderConfigPanel;
