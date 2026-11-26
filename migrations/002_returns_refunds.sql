
-- ============================================
-- BOUTIQUEPRO MODULE 9
-- RETURNS, REFUNDS AND VOIDED SALES
-- ============================================

CREATE TABLE IF NOT EXISTS sales_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    sale_id UUID NOT NULL REFERENCES sales(id),
    processed_by UUID NOT NULL REFERENCES users(id),
    return_no VARCHAR(60) NOT NULL UNIQUE,
    reason TEXT NOT NULL,
    subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
    refund_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'completed'
        CHECK (status IN ('completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (subtotal >= 0),
    CHECK (refund_amount >= 0)
);

CREATE TABLE IF NOT EXISTS sales_return_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID NOT NULL REFERENCES sales_returns(id),
    sale_item_id UUID NOT NULL REFERENCES sale_items(id),
    product_id UUID NOT NULL REFERENCES products(id),
    product_name VARCHAR(180) NOT NULL,
    sku VARCHAR(60) NOT NULL,
    quantity NUMERIC(14,3) NOT NULL,
    unit_price NUMERIC(14,2) NOT NULL,
    unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
    line_total NUMERIC(14,2) NOT NULL,
    restock BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (quantity > 0),
    CHECK (unit_price >= 0),
    CHECK (unit_cost >= 0),
    CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID NOT NULL REFERENCES sales_returns(id),
    payment_method_id SMALLINT NOT NULL
        REFERENCES payment_methods(id),
    processed_by UUID NOT NULL REFERENCES users(id),
    amount NUMERIC(14,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'completed', 'failed')),
    provider_reference VARCHAR(120),
    note TEXT,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_sales_returns_sale
ON sales_returns(sale_id);

CREATE INDEX IF NOT EXISTS idx_sales_returns_branch_date
ON sales_returns(branch_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_return_items_sale_item
ON sales_return_items(sale_item_id);

CREATE INDEX IF NOT EXISTS idx_refunds_return
ON refunds(return_id);

CREATE INDEX IF NOT EXISTS idx_refunds_status
ON refunds(status);

CREATE INDEX IF NOT EXISTS idx_stock_balances_branch_product
ON stock_balances(branch_id, product_id);
