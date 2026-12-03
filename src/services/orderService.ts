import { Company, Order } from '../../types';

/**
 * ==============================================================================
 * DOCUMENTAÇÃO DE NEGÓCIO - API DE PEDIDOS DE PRODUÇÃO & ROTA (PJ)
 * ==============================================================================
 *
 * 1. FONTE ÚNICA DE VERDADE:
 *    - Centraliza a geração da fila de Produção & Recorrência por data/turno.
 *    - O Acerto de Rota consome exclusivamente os pedidos presentes na fila de
 *      Produção & Recorrência (filtrados para clientes marcados como Rota),
 *      garantindo que exclusões ou edições na produção reflitam na rota.
 * ==============================================================================
 */

export const SKIPPED_DRAFTS_STORAGE_KEY = 'skipped_production_drafts';

export interface QueueItem {
  company: Company;
  order: Order;
  isDraft: boolean;
  isConfirmed?: boolean;
}

export const getDraftSkipKey = (
  companyId: string,
  period: 'morning' | 'afternoon',
  dateStr: string
): string => `${companyId}-${period}-${dateStr}`;

export const getSkippedProductionDrafts = (): string[] => {
  try {
    const saved = localStorage.getItem(SKIPPED_DRAFTS_STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

export const saveSkippedProductionDrafts = (keys: string[]): void => {
  try {
    localStorage.setItem(SKIPPED_DRAFTS_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // ignore storage errors
  }
};

export const getLocalDateString = (offsetDays = 0): string => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Retorna todos os itens da fila de Produção & Recorrência para uma data (e opcionalmente turno).
 * Respeita pedidos reais (pendentes ou confirmados), recorrências e exclusões salvas.
 */
export const getProductionOrdersForDate = (
  companies: Company[],
  dateStr: string,
  period?: 'morning' | 'afternoon',
  skippedDraftsOverride?: string[]
): QueueItem[] => {
  const targetDate = new Date(dateStr + 'T12:00:00Z');
  const targetDay = targetDate.getUTCDay();
  const skippedDrafts = skippedDraftsOverride ?? getSkippedProductionDrafts();

  const pjCompanies = companies.filter((c) => c.type === 'PJ' && c.orderScheduling);
  const periods: ('morning' | 'afternoon')[] = period ? [period] : ['morning', 'afternoon'];
  const list: QueueItem[] = [];

  pjCompanies.forEach((company) => {
    periods.forEach((p) => {
      const realOrders = company.orders.filter(
        (o) => !o.isDoorSale && o.date === dateStr && o.period === p
      );

      if (realOrders.length > 0) {
        realOrders.forEach((order) => {
          list.push({
            company,
            order,
            isDraft: false,
            isConfirmed: order.status === 'confirmed',
          });
        });
      } else if (!skippedDrafts.includes(getDraftSkipKey(company.id, p, dateStr))) {
        company.recurringOrders?.forEach((config) => {
          if (config.period === p) {
            let applies = false;
            if (config.recurrence.type === 'daily') {
              applies = true;
            } else if (config.recurrence.type === 'weekdays') {
              applies = targetDay >= 1 && targetDay <= 5;
            } else if (config.recurrence.type === 'custom' && config.recurrence.daysOfWeek) {
              applies = config.recurrence.daysOfWeek.includes(targetDay);
            }

            if (applies && config.items.length > 0) {
              list.push({
                company,
                order: {
                  id: `draft-${company.id}-${p}-${dateStr}`,
                  date: dateStr,
                  items: config.items.map((it, idx) => ({
                    id: `item-${idx}`,
                    productName: it.productName,
                    quantity: it.quantity,
                    price: 0,
                  })),
                  status: 'pending',
                  period: p,
                },
                isDraft: true,
                isConfirmed: false,
              });
            }
          }
        });
      }
    });
  });

  return list.sort((a, b) => a.company.name.localeCompare(b.company.name));
};

/**
 * API que puxa todos os pedidos de CNPJ (PJ) marcados com recorrência ativa para uma data específica.
 */
export const getRecurringPJOrdersByDate = (
  companies: Company[],
  dateStr: string
): QueueItem[] => {
  return getProductionOrdersForDate(companies, dateStr);
};

/**
 * Retorna exclusivamente os pedidos presentes em Produção & Recorrência
 * pertencentes a clientes marcados como Cliente de Rota.
 */
export const getRouteRecurringOrdersByDate = (
  companies: Company[],
  dateStr: string
): QueueItem[] => {
  return getProductionOrdersForDate(companies, dateStr).filter((item) =>
    Boolean(item.company.isRouteCustomer)
  );
};

/**
 * Retorna a data de amanhã no formato YYYY-MM-DD
 */
export const getTomorrowDateStr = (): string => {
  return getLocalDateString(1);
};

/**
 * API que puxa todos os pedidos de CNPJ (PJ) marcados com recorrência ativa para amanhã.
 * @deprecated Use getRecurringPJOrdersByDate
 */
export const getTomorrowRecurringPJOrders = (companies: Company[]): QueueItem[] => {
  return getRecurringPJOrdersByDate(companies, getTomorrowDateStr());
};
