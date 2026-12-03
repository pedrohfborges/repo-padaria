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

type EditableRule = RecurringOrderConfig & { id: string };

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKENDS = [0, 6];

const DAYS_SHORT = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DAYS_MED = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DAYS_FULL = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

const createRuleId = () => `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const getEffectiveDays = (recurrence: RecurringOrderConfig['recurrence']): number[] => {
  if (recurrence.type === 'daily') return ALL_DAYS;
  if (recurrence.type === 'weekdays') return WEEKDAYS;
  if (recurrence.type === 'weekends') return WEEKENDS;
  return recurrence.daysOfWeek || [];
};

const getFrequencySummary = (recurrence: RecurringOrderConfig['recurrence']): string => {
  if (recurrence.type === 'daily') return 'Todos os dias';
  if (recurrence.type === 'weekdays') return 'Seg a Sex';
  if (recurrence.type === 'weekends') return 'Sáb e Dom';
  const days = recurrence.daysOfWeek || [];
  if (days.length === 0) return 'Nenhum dia selecionado';
  return days.map((d) => DAYS_MED[d]).join(', ');
};

const normalizeRulesForPeriod = (
  recurringOrders: RecurringOrderConfig[] | undefined,
  period: 'morning' | 'afternoon'
): EditableRule[] => {
  const existing = (recurringOrders || []).filter((o) => o.period === period);
  if (existing.length > 0) {
    return existing.map((o, idx) => {
      const normalizedType: RecurrenceType =
        o.recurrence.type === 'weekends' ? 'custom' : o.recurrence.type;
      return {
        ...o,
        id: o.id || `rec-${period}-${idx}`,
        items: o.items.map((it) => ({ ...it })),
        recurrence: {
          ...o.recurrence,
          type: normalizedType,
          daysOfWeek: getEffectiveDays(o.recurrence),
        },
      };
    });
  }
  return [
    {
      id: `rec-${period}-default`,
      period,
      items: [],
      recurrence: { type: 'daily', daysOfWeek: [...ALL_DAYS] },
    },
  ];
};

const RecurringOrderConfigComponent: React.FC<RecurringOrderConfigProps> = ({
  recurringOrders,
  companyName,
  availableProducts,
  onUpdate,
}) => {
  const [morningRules, setMorningRules] = useState<EditableRule[]>(() =>
    normalizeRulesForPeriod(recurringOrders, 'morning')
  );
  const [afternoonRules, setAfternoonRules] = useState<EditableRule[]>(() =>
    normalizeRulesForPeriod(recurringOrders, 'afternoon')
  );
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    setMorningRules(normalizeRulesForPeriod(recurringOrders, 'morning'));
    setAfternoonRules(normalizeRulesForPeriod(recurringOrders, 'afternoon'));
    setHasChanges(false);
  }, [recurringOrders]);

  const setRulesForPeriod = (
    period: 'morning' | 'afternoon',
    updater: (prev: EditableRule[]) => EditableRule[]
  ) => {
    if (period === 'morning') setMorningRules(updater);
    else setAfternoonRules(updater);
    setHasChanges(true);
  };

  const handleAddRule = (period: 'morning' | 'afternoon') => {
    setRulesForPeriod(period, (prev) => {
      const covered = new Set<number>();
      prev.forEach((rule) => {
        if (rule.items.length > 0 || prev.length > 0) {
          getEffectiveDays(rule.recurrence).forEach((d) => covered.add(d));
        }
      });

      const uncovered = ALL_DAYS.filter((d) => !covered.has(d));
      let nextType: RecurrenceType = 'custom';
      let nextDays: number[] = [...WEEKENDS];

      if (
        uncovered.length === 5 &&
        WEEKDAYS.every((d) => uncovered.includes(d))
      ) {
        nextType = 'weekdays';
        nextDays = [...WEEKDAYS];
      } else if (uncovered.length > 0) {
        nextType = 'custom';
        nextDays = uncovered;
      } else {
        nextType = 'custom';
        nextDays = [...WEEKENDS];
      }

      const suggestedProduct =
        prev[prev.length - 1]?.items[0]?.productName || availableProducts[0]?.name || '';

      return [
        ...prev,
        {
          id: createRuleId(),
          period,
          items: suggestedProduct ? [{ productName: suggestedProduct, quantity: 1 }] : [],
          recurrence: {
            type: nextType,
            daysOfWeek: nextDays,
          },
        },
      ];
    });
  };

  const handleRemoveRule = (period: 'morning' | 'afternoon', ruleId: string) => {
    setRulesForPeriod(period, (prev) => {
      const remaining = prev.filter((r) => r.id !== ruleId);
      if (remaining.length === 0) {
        return [
          {
            id: createRuleId(),
            period,
            items: [],
            recurrence: { type: 'daily', daysOfWeek: [...ALL_DAYS] },
          },
        ];
      }
      return remaining;
    });
  };

  const handleAddItem = (period: 'morning' | 'afternoon', ruleId: string) => {
    setRulesForPeriod(period, (prev) =>
      prev.map((rule) =>
        rule.id === ruleId
          ? { ...rule, items: [...rule.items, { productName: '', quantity: 1 }] }
          : rule
      )
    );
  };

  const handleRemoveItem = (
    period: 'morning' | 'afternoon',
    ruleId: string,
    index: number
  ) => {
    setRulesForPeriod(period, (prev) =>
      prev.map((rule) =>
        rule.id === ruleId
          ? { ...rule, items: rule.items.filter((_, i) => i !== index) }
          : rule
      )
    );
  };

  const handleItemChange = (
    period: 'morning' | 'afternoon',
    ruleId: string,
    index: number,
    field: 'productName' | 'quantity',
    value: string | number
  ) => {
    setRulesForPeriod(period, (prev) =>
      prev.map((rule) => {
        if (rule.id !== ruleId) return rule;
        const newItems = rule.items.map((item, i) => {
          if (i !== index) return item;
          if (field === 'quantity') {
            const val = Number(value);
            return { ...item, quantity: isNaN(val) || val < 1 ? 1 : val };
          }
          return { ...item, productName: value as string };
        });
        return { ...rule, items: newItems };
      })
    );
  };

  const handleRecurrenceTypeChange = (
    period: 'morning' | 'afternoon',
    ruleId: string,
    type: RecurrenceType
  ) => {
    setRulesForPeriod(period, (prev) =>
      prev.map((rule) => {
        if (rule.id !== ruleId) return rule;
        let days = rule.recurrence.daysOfWeek || [...ALL_DAYS];
        if (type === 'daily') days = [...ALL_DAYS];
        else if (type === 'weekdays') days = [...WEEKDAYS];
        else if (type === 'weekends') days = [...WEEKENDS];
        return { ...rule, recurrence: { ...rule.recurrence, type, daysOfWeek: days } };
      })
    );
  };

  const toggleDay = (period: 'morning' | 'afternoon', ruleId: string, day: number) => {
    setRulesForPeriod(period, (prev) =>
      prev.map((rule) => {
        if (rule.id !== ruleId) return rule;
        const baseDays = getEffectiveDays(rule.recurrence);
        const newDays = baseDays.includes(day)
          ? baseDays.filter((d) => d !== day)
          : [...baseDays, day].sort();
        return {
          ...rule,
          recurrence: { ...rule.recurrence, type: 'custom', daysOfWeek: newDays },
        };
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const allRules = [...morningRules, ...afternoonRules];
    const finalOrders: RecurringOrderConfig[] = allRules
      .map((rule) => ({
        id: rule.id,
        period: rule.period,
        items: rule.items.filter((it) => it.productName !== '' && it.quantity > 0),
        recurrence: {
          ...rule.recurrence,
          daysOfWeek: getEffectiveDays(rule.recurrence),
        },
      }))
      .filter((rule) => rule.items.length > 0);

    onUpdate(finalOrders);
    setHasChanges(false);
  };

  const handleCancel = () => {
    setMorningRules(normalizeRulesForPeriod(recurringOrders, 'morning'));
    setAfternoonRules(normalizeRulesForPeriod(recurringOrders, 'afternoon'));
    setHasChanges(false);
  };

  const getOverlappingDays = (rules: EditableRule[]): number[] => {
    const dayCounts = new Map<number, number>();
    rules.forEach((rule) => {
      const hasValidItems = rule.items.some((it) => it.productName !== '');
      if (!hasValidItems) return;
      getEffectiveDays(rule.recurrence).forEach((d) => {
        dayCounts.set(d, (dayCounts.get(d) || 0) + 1);
      });
    });
    return ALL_DAYS.filter((d) => (dayCounts.get(d) || 0) > 1);
  };

  const renderPeriodConfig = (period: 'morning' | 'afternoon') => {
    const rules = period === 'morning' ? morningRules : afternoonRules;
    const isMorning = period === 'morning';
    const Icon = isMorning ? SunIcon : MoonIcon;
    const activeRulesCount = rules.filter((r) => r.items.length > 0).length;
    const totalItemsCount = rules.reduce((acc, r) => acc + r.items.length, 0);
    const overlappingDays = getOverlappingDays(rules);

    return (
      <div className="bg-slate-50/70 p-5 rounded-xl border border-slate-200/80 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-lg shrink-0 ${
                isMorning ? 'bg-amber-50 text-amber-600' : 'bg-indigo-50 text-indigo-600'
              }`}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-display font-semibold text-slate-900">
                {isMorning ? 'Turno da Manhã' : 'Turno da Tarde'}
              </h4>
              <p className="text-xs text-slate-500">
                {rules.length > 1
                  ? `${rules.length} recorrências · ${totalItemsCount} item(ns)`
                  : `${totalItemsCount} item(ns) configurado(s)`}
                {activeRulesCount === 0 && rules.length > 1 ? '' : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleAddRule(period)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:border-orange-400 hover:text-orange-600 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Nova Recorrência
          </button>
        </div>

        {overlappingDays.length > 0 && (
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2 text-xs text-amber-800">
            <ExclamationCircleIcon className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Sobreposição:</strong>{' '}
              {overlappingDays.map((d) => DAYS_FULL[d]).join(', ')} aparece(m) em mais de uma
              recorrência deste turno (as quantidades serão somadas nesses dias).
            </span>
          </div>
        )}

        <div className="space-y-4">
          {rules.map((config, ruleIdx) => {
            const activeDays = getEffectiveDays(config.recurrence);

            return (
              <div
                key={config.id}
                className="bg-white p-4 rounded-xl border border-slate-200/80 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-slate-800">
                      Recorrência {ruleIdx + 1}
                    </span>
                    <span className="text-[11px] text-slate-400 truncate">
                      · {getFrequencySummary(config.recurrence)}
                    </span>
                  </div>
                  {(rules.length > 1 || config.items.length > 0) && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRule(period, config.id)}
                      className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                      title={
                        rules.length > 1
                          ? 'Remover esta recorrência'
                          : 'Limpar esta recorrência'
                      }
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  )}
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
                            handleItemChange(
                              period,
                              config.id,
                              index,
                              'productName',
                              e.target.value
                            )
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
                          min={1}
                          value={isNaN(item.quantity) ? '' : item.quantity}
                          onChange={(e) =>
                            handleItemChange(
                              period,
                              config.id,
                              index,
                              'quantity',
                              e.target.value
                            )
                          }
                          className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-sm font-mono tabular-nums text-center text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(period, config.id, index)}
                        className="p-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        title="Remover item"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleAddItem(period, config.id)}
                    className="flex items-center justify-center gap-1.5 w-full py-2 border border-dashed border-slate-300 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 hover:border-orange-400 hover:text-orange-600 transition-colors cursor-pointer"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    Adicionar Produto
                  </button>
                </div>

                {/* Frequency */}
                <div className="pt-3 border-t border-slate-100">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 mb-2.5">
                    <CalendarDaysIcon className="h-4 w-4 text-slate-400" />
                    Frequência de entrega
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'daily', label: 'Diário' },
                        { id: 'weekdays', label: 'Seg a Sex' },
                        { id: 'custom', label: 'Personalizado' },
                      ] as { id: RecurrenceType; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          handleRecurrenceTypeChange(period, config.id, opt.id)
                        }
                        className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          config.recurrence.type === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-2.5 p-2.5 bg-slate-50/70 border border-slate-200/80 rounded-lg">
                    <div className="flex justify-center gap-1.5">
                      {DAYS_SHORT.map((label, dayIdx) => {
                        const active = activeDays.includes(dayIdx);
                        return (
                          <button
                            key={dayIdx}
                            type="button"
                            onClick={() => toggleDay(period, config.id, dayIdx)}
                            title={DAYS_FULL[dayIdx]}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-medium text-xs transition-colors border cursor-pointer ${
                              active
                                ? config.recurrence.type === 'custom'
                                  ? 'bg-orange-600 border-orange-600 text-white'
                                  : 'bg-orange-50 border-orange-300 text-orange-700'
                                : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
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
          })}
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
            Configure uma ou mais regras por turno e dias da semana para geração automática de previsões de{' '}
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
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
