
/**
 * ==============================================================================
 * DOCUMENTAÇÃO DE NEGÓCIO - MODELOS DE DADOS
 * ==============================================================================
 * 
 * 1. CLIENTES (COMPANY):
 *    - Diferencia PF/PJ.
 *    - 'doorSale': Habilita venda direta no balcão com assinaturas.
 *    - 'orderScheduling': Habilita agendamento automático via recorrência.
 *    - 'productSettings': Preços customizados por cliente.
 * 
 * 2. PEDIDOS (ORDER):
 *    - 'pending': Agendado, aguardando produção.
 *    - 'confirmed': Produzido e oficializado.
 *    - 'isDoorSale': Venda rápida com assinaturas de vendedor e comprador.
 * 
 * 3. RECORRÊNCIA (RECURRINGORDERCONFIG):
 *    - Define a lógica de geração automática de pedidos para a produção.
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
  signature?: string; // Base64 encoded image string
  sellerSignature?: string; // Base64 encoded image string
  sellerSignatureTime?: string; // ISO string
  buyerSignature?: string; // Base64 encoded image string
  buyerSignatureTime?: string; // ISO string
  status?: 'pending' | 'confirmed';
  isDoorSale?: boolean; // Novo campo para identificar vendas na porta
  period?: 'morning' | 'afternoon'; // Novo campo para identificar o período do pedido
  amountPaid?: number; // Valor pago pelo cliente na venda na porta
  previousBalanceIncluded?: number; // Saldo pendente anterior somado nesta cobrança
  remainingBalanceAfter?: number; // Saldo restante após esta venda/pagamento
  isBalancePaymentOnly?: boolean; // Indica pagamento exclusivo de saldo pendente sem novos itens
}

export type ProductPriceUnit = 'UNID' | 'KG';

export interface CompanyProductSetting {
  productId: string;
  buys: boolean;
  price: number;
  priceUnit?: ProductPriceUnit;
}

export type RecurrenceType = 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'custom';

export interface RecurringOrderConfig {
  id?: string;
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
  orderScheduling?: boolean; // Novo campo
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

export type IngredientUnit = 'kg' | 'g' | 'L' | 'ml' | 'un';

export interface RecipeIngredient {
  id: string;
  name: string;
  quantity: number;
  unit: IngredientUnit;
}

export interface Recipe {
  id: string;
  productId: string;
  productName: string;
  yieldQuantity: number;
  ingredients: RecipeIngredient[];
  notes?: string;
  updatedAt?: string;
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
  number?: string;
  bairro?: string;
  cep?: string;
  municipio?: string;
  uf?: string;
  phone: string;
  email: string;
  cnpj: string;
  ie?: string;
  crt?: string;
  nextNF?: number;
  serie?: number;
}
