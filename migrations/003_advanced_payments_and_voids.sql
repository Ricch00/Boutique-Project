
-- BoutiquePro
-- Migration 003: Advanced Payments and Sale Voids

-- Payment reconciliation metadata
ALTER TABLE payments
ADD COLUMN IF NOT EXISTS received_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS note TEXT,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Refund tracking metadata
ALTER TABLE refunds
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Track who voided a sale and why.
ALTER TABLE sales
ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS void_reason TEXT;

-- Ensure voided sales have an explanation.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'sales_void_reason_required'
          AND conrelid = 'public.sales'::regclass
    ) THEN
        ALTER TABLE sales
        ADD CONSTRAINT sales_void_reason_required
        CHECK (
            status <> 'voided'
            OR (
                voided_by IS NOT NULL
                AND voided_at IS NOT NULL
                AND NULLIF(BTRIM(void_reason), '') IS NOT NULL
            )
        );
    END IF;
END $$;

-- Helpful indexes for payment searches and reconciliation.
CREATE INDEX IF NOT EXISTS idx_payments_sale
ON payments(sale_id);

CREATE INDEX IF NOT EXISTS idx_payments_reference
ON payments(provider_reference);

CREATE INDEX IF NOT EXISTS idx_payments_method_status
ON payments(payment_method_id, status);

CREATE INDEX IF NOT EXISTS idx_sales_branch_status_date
ON sales(branch_id, status, created_at DESC);
