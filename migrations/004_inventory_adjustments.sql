
-- BoutiquePro
-- Migration 004: Stocktaking and Inventory Adjustments

CREATE TABLE IF NOT EXISTS inventory_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    adjustment_no VARCHAR(60) NOT NULL UNIQUE,
    created_by UUID NOT NULL REFERENCES users(id),
    posted_by UUID REFERENCES users(id),
    reason TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    posted_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT inventory_adjustments_status_check
        CHECK (status IN ('draft', 'posted', 'cancelled')),

    CONSTRAINT inventory_adjustments_posting_check
        CHECK (
            status <> 'posted'
            OR (posted_by IS NOT NULL AND posted_at IS NOT NULL)
        )
);

CREATE TABLE IF NOT EXISTS inventory_adjustment_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    adjustment_id UUID NOT NULL
        REFERENCES inventory_adjustments(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    system_quantity NUMERIC(14,3) NOT NULL,
    counted_quantity NUMERIC(14,3) NOT NULL,
    difference NUMERIC(14,3)
        GENERATED ALWAYS AS (counted_quantity - system_quantity) STORED,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT inventory_adjustment_items_quantity_check
        CHECK (system_quantity >= 0 AND counted_quantity >= 0),

    CONSTRAINT inventory_adjustment_items_unique_product
        UNIQUE (adjustment_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_adjustments_branch
ON inventory_adjustments(branch_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_adjustments_status
ON inventory_adjustments(status);

CREATE INDEX IF NOT EXISTS idx_inventory_adjustment_items_adjustment
ON inventory_adjustment_items(adjustment_id);

CREATE INDEX IF NOT EXISTS idx_inventory_adjustment_items_product
ON inventory_adjustment_items(product_id);
