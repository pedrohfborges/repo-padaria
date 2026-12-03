# Documentação do Backend — Sistema de Gestão de Padaria (Engenho do Pão)

Este documento especifica a arquitetura, o modelo de dados em **PostgreSQL**, as regras de negócio exatas do frontend e o contrato de API REST (`/api/*`) para que um backend real reproduza fielmente todo o funcionamento atualmente operado no cliente.

---

## 1. Visão Geral da Arquitetura

- **Stack sugerida:** Node.js (Express / Fastify) + TypeScript + PostgreSQL (`pg` ou Prisma/Drizzle).
- **Autenticação:** JWT (`Authorization: Bearer <token>`) com hash de senha (`bcrypt` / `argon2`).
- **Formato de datas:** ISO `YYYY-MM-DD` no banco (`DATE`) e strings compatíveis nas respostas para evitar deslocamento de fuso horário (`T12:00:00Z` no cálculo de dia da semana).
- **Valores monetários:** `NUMERIC(12, 4)` para preços unitários/kg (suporta frações de centavo na conversão de KG para unidade) e `NUMERIC(12, 2)` para totais.

---

## 2. Schema PostgreSQL (DDL)

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE system_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  company_name VARCHAR(180) NOT NULL,
  logo_url TEXT,
  address VARCHAR(255) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(160) NOT NULL,
  cnpj VARCHAR(20) NOT NULL,
  ie VARCHAR(30),
  crt VARCHAR(4) DEFAULT '1',
  next_nf INTEGER NOT NULL DEFAULT 1,
  serie INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE products (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  grams_per_unit INTEGER NOT NULL DEFAULT 50 CHECK (grams_per_unit > 0),
  ncm VARCHAR(10) NOT NULL DEFAULT '19059090',
  cfop VARCHAR(6) NOT NULL DEFAULT '5102',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(180) NOT NULL,
  type VARCHAR(2) NOT NULL CHECK (type IN ('PF', 'PJ')),
  cnpj VARCHAR(20),
  cpf VARCHAR(16),
  inscricao_estadual VARCHAR(30),
  address VARCHAR(255) NOT NULL,
  number VARCHAR(30) DEFAULT 'S/N',
  bairro VARCHAR(120) DEFAULT 'Centro',
  cep VARCHAR(12) NOT NULL,
  municipio VARCHAR(120) DEFAULT 'Belo Horizonte',
  uf VARCHAR(2) DEFAULT 'MG',
  phone VARCHAR(30) NOT NULL,
  logo_url TEXT,
  door_sale BOOLEAN NOT NULL DEFAULT FALSE,
  order_scheduling BOOLEAN NOT NULL DEFAULT TRUE,
  emite_nf BOOLEAN NOT NULL DEFAULT FALSE,
  is_route_customer BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE company_product_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id VARCHAR(20) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  buys BOOLEAN NOT NULL DEFAULT FALSE,
  price NUMERIC(12, 4) NOT NULL DEFAULT 0,
  price_unit VARCHAR(4) NOT NULL DEFAULT 'UNID' CHECK (price_unit IN ('UNID', 'KG')),
  UNIQUE (company_id, product_id)
);

CREATE TABLE recurring_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period VARCHAR(10) NOT NULL CHECK (period IN ('morning', 'afternoon')),
  recurrence_type VARCHAR(20) NOT NULL CHECK (recurrence_type IN ('daily', 'weekdays', 'weekends', 'weekly', 'custom')),
  days_of_week INTEGER[] -- 0=Dom .. 6=Sab (permite múltiplas recorrências por turno)
);

CREATE TABLE recurring_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recurring_order_id UUID NOT NULL REFERENCES recurring_orders(id) ON DELETE CASCADE,
  product_name VARCHAR(160) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  order_date DATE NOT NULL,
  period VARCHAR(10) CHECK (period IN ('morning', 'afternoon')),
  status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed')),
  is_door_sale BOOLEAN NOT NULL DEFAULT FALSE,
  seller_signature TEXT,
  seller_signature_time TIMESTAMPTZ,
  buyer_signature TEXT,
  buyer_signature_time TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_name VARCHAR(160) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 4) NOT NULL,
  billed_by_weight BOOLEAN NOT NULL DEFAULT FALSE,
  kg_price NUMERIC(12, 4),
  grams_per_unit INTEGER
);

CREATE TABLE skipped_production_drafts (
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period VARCHAR(10) NOT NULL CHECK (period IN ('morning', 'afternoon')),
  draft_date DATE NOT NULL,
  PRIMARY KEY (company_id, period, draft_date)
);

CREATE TABLE route_completions (
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  route_date DATE NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (company_id, route_date)
);

CREATE TABLE nfe_emissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id),
  nf_number INTEGER NOT NULL,
  serie INTEGER NOT NULL DEFAULT 1,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_value NUMERIC(12, 2) NOT NULL,
  xml_content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 3. Regras de Negócio Essenciais

### 3.1. Produtos (Sem Categoria / Sem Unidade Fixa)
- Todo produto possui obrigatoriamente: `name`, `gramsPerUnit` (padrão `50`), `ncm` (padrão `19059090`) e `cfop` (padrão `5102`).
- Não existem campos de `category` nem `unit` no produto; a unidade de cobrança (`UNID` ou `KG`) é definida **por cliente** na tabela `company_product_settings`.

### 3.2. Precificação por Unidade vs. por KG
Para qualquer pedido de um cliente em um produto:
- `grams = product.grams_per_unit ?? 50`
- Se `setting.price_unit === 'UNID'`:
  - `effectiveUnitPrice = setting.price`
  - `billedByWeight = false`
- Se `setting.price_unit === 'KG'`:
  - `effectiveUnitPrice = setting.price * (grams / 1000)`
  - `billedByWeight = true`
  - `kgPrice = setting.price`
  - `gramsPerUnit = grams`
- O snapshot calculado é gravado em `order_items` no momento da confirmação para preservar o histórico financeiro caso a tabela de preços mude no futuro.

### 3.3. Fila de Produção & Recorrência
Dado `(dateStr, period)`:
1. Selecionar clientes `type = 'PJ'` e `order_scheduling = true`.
2. Verificar se existe pedido real (`is_door_sale = false`) naquela data e turno:
   - Se houver, retornar os pedidos reais (`isDraft = false`, `isConfirmed = (status === 'confirmed')`).
3. Caso não haja pedido real:
   - Se `(company_id, period, dateStr)` estiver em `skipped_production_drafts`, **não** gerar rascunho.
   - Caso contrário, verificar `recurring_orders` do turno:
     - `daily`: sempre se aplica.
     - `weekdays`: `dayOfWeek` entre `1` (Seg) e `5` (Sex).
     - `custom`: `dayOfWeek` contido em `days_of_week`.
   - Retornar como item virtual (`isDraft = true`).
4. **Confirmar:** insere pedido real `status = 'confirmed'` (ou atualiza existente) e remove entrada de `skipped_production_drafts`.
5. **Excluir/Pular:** registra `(company_id, period, dateStr)` em `skipped_production_drafts` e, se não for rascunho, remove o pedido real.

### 3.4. Acerto de Rota
- Consome os mesmos itens da fila para `dateStr`, filtrando `is_route_customer = true`.
- Agrupa turno **Manhã** + **Tarde** em um único cartão por cliente.
- Marcação de entrega salva/remove em `route_completions(company_id, route_date)`.

### 3.5. Venda na Porta
- Apenas clientes com `door_sale = true`.
- Pedidos gravados com `is_door_sale = true`, suportando assinatura digital em Base64 (`seller_signature` + `seller_signature_time` e `buyer_signature` + `buyer_signature_time`).

### 3.6. Fechamento Mensal
- Agrega pedidos do mês `YYYY-MM` (confirmados, ou incluindo pendentes se `includePending = true`, com filtro opcional de turno `all | morning | afternoon`).
- Calcula dia a dia (1..último dia do mês), `SOMA` (unidades), `totalKilos = (totalUnits * gramsPerUnit) / 1000`, `price`, `subtotal` (`pricingBasis === 'kg' ? totalKilos * price : totalUnits * price`) e `grandTotal`.

### 3.7. Emissão de NF-e (XML 4.00 — Série Fixa 1)
1. **Prévia (Conferência):** endpoint recebe `companyId`, `startDate`, `endDate`, `nfNumber` (sem incrementar ainda `next_nf`).
   - Agrupa todos os pedidos `status = 'confirmed'` do período por `product_name`.
   - Para cada item consolidado:
     - Determina modelo de cobrança (`UN` ou `KG`) pela tabela de preços do cliente (`company_product_settings`).
     - Se `UN`: `uCom = 'UN'`, `qCom = totalUnits`, `vUnCom = unitPrice`.
     - Se `KG`: `uCom = 'KG'`, `qCom = (totalUnits * gramsPerUnit) / 1000`, `vUnCom = kgPrice`.
     - `total = round(qCom * vUnCom, 2)`.
   - Retorna planilha consolidada + lista detalhada dos pedidos do período.
2. **Confirmação e Geração XML:** gera XML `<nfeProc versao="4.00">` (emitente `CRT=1`, `CSOSN=102`, `serie=1`, `indIEDest=9`, `<IE>` opcional se informada no cliente, `<infCpl>` com texto complementar + Simples Nacional), salva registro em `nfe_emissions` e só então incrementa `system_settings.next_nf = nfNumber + 1`.

---

## 4. Endpoints REST (`/api/*`)

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/auth/login` | Autentica usuário e retorna token JWT + dados do usuário |
| `GET` / `PUT` | `/api/settings` | Lê ou atualiza dados do emitente e `nextNF` (série fixa 1) |
| `GET` / `POST` / `DELETE` | `/api/users` | Gerencia usuários operadores/administradores |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/products` | CRUD de produtos (`name`, `gramsPerUnit`, `ncm`, `cfop`) |
| `GET` / `POST` / `PUT` / `DELETE` | `/api/companies` | CRUD de clientes (`PF`/`PJ`, IE, flags de rota/NF-e/porta) |
| `PUT` | `/api/companies/:id/product-settings` | Atualiza tabela de preços (`buys`, `price`, `priceUnit`) |
| `PUT` | `/api/companies/:id/recurring-orders` | Atualiza configuração de recorrência Manhã/Tarde |
| `GET` | `/api/production/queue?date=YYYY-MM-DD&period=morning\|afternoon` | Retorna fila combinando pedidos reais e rascunhos recorrentes |
| `POST` | `/api/production/confirm` | Confirma item da fila criando/atualizando pedido |
| `POST` | `/api/production/unconfirm` | Reabre pedido confirmado para `pending` |
| `DELETE` | `/api/production/skip` | Remove pedido e/ou marca rascunho como pulado |
| `GET` | `/api/route?date=YYYY-MM-DD` | Lista clientes de rota agrupados (manhã + tarde) e status de entrega |
| `POST` | `/api/route/toggle` | Alterna conclusão da entrega do cliente na data |
| `GET` / `POST` / `DELETE` | `/api/orders` | Lista/cria/remove pedidos manuais e de venda na porta |
| `PATCH` | `/api/orders/:id/signature` | Salva assinatura do vendedor ou comprador com timestamp |
| `GET` | `/api/reports/overview?range=7d\|month\|30d\|all` | KPIs, série diária, canais, top produtos e top clientes |
| `GET` | `/api/reports/monthly-closing` | Dados consolidados para fechamento mensal |
| `POST` | `/api/nfe/preview` | Retorna planilha consolidada + pedidos para conferência no modal |
| `POST` | `/api/nfe/confirm` | Gera XML 4.00, grava histórico e incrementa `next_nf` |
