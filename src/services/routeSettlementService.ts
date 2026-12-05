import { Company, Product } from '../../types';
import { getEffectiveOrderUnitPrice } from '../lib/pricing';
import { QueueItem } from './orderService';

export const ROUTE_SETTLEMENT_STORAGE_KEY = 'route_settlement_ledger_v1';

export interface RouteSettlementRecord {
  id: string; // `${companyId}__${date}`
  companyId: string;
  date: string; // YYYY-MM-DD
  dayTotal: number;
  amountPaid: number;
  note?: string;
  updatedAt: string;
}

export const formatBRL = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const roundCurrency = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const parseDecimalInput = (raw: string): number => {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
};

export const shiftDateString = (dateStr: string, deltaDays: number): string => {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const loadRouteSettlementLedger = (): RouteSettlementRecord[] => {
  try {
    const raw = localStorage.getItem(ROUTE_SETTLEMENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveRouteSettlementLedger = (records: RouteSettlementRecord[]): void => {
  try {
    localStorage.setItem(ROUTE_SETTLEMENT_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
};

export const upsertRouteSettlementRecord = (
  records: RouteSettlementRecord[],
  entry: Omit<RouteSettlementRecord, 'id' | 'updatedAt'>
): RouteSettlementRecord[] => {
  const id = `${entry.companyId}__${entry.date}`;
  const updatedRecord: RouteSettlementRecord = {
    ...entry,
    id,
    dayTotal: roundCurrency(entry.dayTotal),
    amountPaid: roundCurrency(entry.amountPaid),
    updatedAt: new Date().toISOString(),
  };

  const exists = records.some((r) => r.id === id);
  const next = exists
    ? records.map((r) => (r.id === id ? updatedRecord : r))
    : [...records, updatedRecord];

  saveRouteSettlementLedger(next);
  return next;
};

export const removeRouteSettlementRecord = (
  records: RouteSettlementRecord[],
  companyId: string,
  date: string
): RouteSettlementRecord[] => {
  const id = `${companyId}__${date}`;
  const next = records.filter((r) => r.id !== id);
  saveRouteSettlementLedger(next);
  return next;
};

/**
 * Calcula o saldo devedor acumulado de um cliente de rota referente a datas
 * estritamente anteriores a `dateStr` (`record.date < dateStr`).
 * Quando em um dia o cliente paga menos que (entrega do dia + saldo anterior),
 * a diferença fica somada automaticamente nos dias seguintes até ser quitada.
 */
export const getRoutePreviousBalance = (
  records: RouteSettlementRecord[],
  companyId: string,
  dateStr: string
): number => {
  const priorRecords = records
    .filter((r) => r.companyId === companyId && r.date < dateStr)
    .sort((a, b) => a.date.localeCompare(b.date));

  let running = 0;
  for (const rec of priorRecords) {
    running = Math.max(0, roundCurrency(running + rec.dayTotal - rec.amountPaid));
  }
  return running;
};

export const getRouteRecordForDate = (
  records: RouteSettlementRecord[],
  companyId: string,
  dateStr: string
): RouteSettlementRecord | undefined => {
  return records.find((r) => r.companyId === companyId && r.date === dateStr);
};

export const getRouteItemUnitPrice = (
  company: Company,
  products: Product[],
  productName: string,
  explicitPrice?: number
): number => {
  if (explicitPrice && explicitPrice > 0) {
    return explicitPrice;
  }
  const product = products.find((p) => p.name === productName);
  const setting = company.productSettings?.find((s) => s.productId === product?.id);
  return getEffectiveOrderUnitPrice(setting, product);
};

export const calculateRouteDayTotal = (
  company: Company,
  products: Product[],
  queueItems: QueueItem[]
): number => {
  const sum = queueItems.reduce((acc, qItem) => {
    const orderTotal = qItem.order.items.reduce((itemAcc, it) => {
      const unitPrice = getRouteItemUnitPrice(company, products, it.productName, it.price);
      return itemAcc + it.quantity * unitPrice;
    }, 0);
    return acc + orderTotal;
  }, 0);
  return roundCurrency(sum);
};
