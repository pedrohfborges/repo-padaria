CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS system_settings (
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

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  grams_per_unit INTEGER NOT NULL DEFAULT 50 CHECK (grams_per_unit > 0),
  ncm VARCHAR(10) NOT NULL DEFAULT '19059090',
  cfop VARCHAR(6) NOT NULL DEFAULT '5102',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS companies (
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

CREATE TABLE IF NOT EXISTS company_product_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id VARCHAR(20) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  buys BOOLEAN NOT NULL DEFAULT FALSE,
  price NUMERIC(12, 4) NOT NULL DEFAULT 0,
  price_unit VARCHAR(4) NOT NULL DEFAULT 'UNID' CHECK (price_unit IN ('UNID', 'KG')),
  UNIQUE (company_id, product_id)
);

CREATE TABLE IF NOT EXISTS recurring_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period VARCHAR(10) NOT NULL CHECK (period IN ('morning', 'afternoon')),
  recurrence_type VARCHAR(20) NOT NULL CHECK (recurrence_type IN ('daily', 'weekdays', 'weekly', 'custom')),
  days_of_week INTEGER[], -- 0=Dom .. 6=Sab
  UNIQUE (company_id, period)
);

CREATE TABLE IF NOT EXISTS recurring_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recurring_order_id UUID NOT NULL REFERENCES recurring_orders(id) ON DELETE CASCADE,
  product_name VARCHAR(160) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS orders (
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

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_name VARCHAR(160) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 4) NOT NULL,
  billed_by_weight BOOLEAN NOT NULL DEFAULT FALSE,
  kg_price NUMERIC(12, 4),
  grams_per_unit INTEGER
);

CREATE TABLE IF NOT EXISTS skipped_production_drafts (
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period VARCHAR(10) NOT NULL CHECK (period IN ('morning', 'afternoon')),
  draft_date DATE NOT NULL,
  PRIMARY KEY (company_id, period, draft_date)
);

CREATE TABLE IF NOT EXISTS route_completions (
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  route_date DATE NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (company_id, route_date)
);

CREATE TABLE IF NOT EXISTS nfe_emissions (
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

CREATE INDEX IF NOT EXISTS idx_orders_company_date ON orders (company_id, order_date);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_recurring_items_order ON recurring_order_items (recurring_order_id);
