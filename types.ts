/**
 * ==============================================================================
 * DOCUMENTAÇÃO DE NEGÓCIO - MODELOS DE DADOS
 * ==============================================================================
 */

export interface OrderItem {
  id: string;
  productName: string;
  quantity: number;
  price: number;
  billedByWeight?: boolean;
  kgPrice?: number;
  gramsPerUnit?: number;
}

export interface Order {
  id: string;
  date: string; // YYYY-MM-DD
  items: OrderItem[];
  signature?: string;
  sellerSignature?: string;
  sellerSignatureTime?: string;
  buyerSignature?: string;
  buyerSignatureTime?: string;
  status?: 'pending' | 'confirmed';
  isDoorSale?: boolean;
  period?: 'morning' | 'afternoon';
}

export type ProductPriceUnit = 'UNID' | 'KG';

export interface CompanyProductSetting {
  productId: string;
  buys: boolean;
  price: number;
  priceUnit?: ProductPriceUnit;
}

export type RecurrenceType = 'daily' | 'weekdays' | 'weekly' | 'custom';

export interface RecurringOrderConfig {
  period: 'morning' | 'afternoon';
  items: Omit<OrderItem, 'id' | 'price'>[];
  recurrence: {
    type: RecurrenceType;
    daysOfWeek?: number[]; // 0=Dom, 1=Seg, ..., 6=Sab
    interval?: number;
    lastGeneratedDate?: string; // YYYY-MM-DD
  };
}

export interface Company {
  id: string;
  name: string;
  type: 'PF' | 'PJ';
  cnpj?: string;
  cpf?: string;
  address: string;
  number?: string;
  bairro?: string;
  cep: string;
  municipio?: string;
  uf?: string;
  phone: string;
  logoUrl: string;
  orders: Order[];
  productSettings?: CompanyProductSetting[];
  doorSale?: boolean;
  orderScheduling?: boolean;
  recurringOrders?: RecurringOrderConfig[];
  emiteNF?: boolean;
  inscricaoEstadual?: string;
  isRouteCustomer?: boolean;
}

export interface Product {
  id: string;
  name: string;
  ncm?: string;
  cfop?: string;
  gramsPerUnit?: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  createdAt: string;
}

export interface SystemSettings {
  companyName: string;
  logoUrl: string;
  address: string;
  phone: string;
  email: string;
  cnpj: string;
  ie?: string;
  crt?: string;
  nextNF?: number;
  serie?: number;
}
