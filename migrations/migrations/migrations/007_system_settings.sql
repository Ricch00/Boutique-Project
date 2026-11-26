-- BoutiquePro
-- Migration 007: System Settings

CREATE TABLE IF NOT EXISTS system_settings (
    setting_key VARCHAR(100) PRIMARY KEY,
    setting_value JSONB NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Boutique information
INSERT INTO system_settings
(setting_key, setting_value, category, description)
VALUES
(
    'boutique_name',
    '"BoutiquePro"',
    'business',
    'Name displayed throughout the application and on receipts.'
),
(
    'boutique_phone',
    '""',
    'business',
    'Boutique contact phone number.'
),
(
    'boutique_email',
    '""',
    'business',
    'Boutique contact email.'
),
(
    'boutique_address',
    '""',
    'business',
    'Physical address of the boutique.'
),

-- Financial settings
(
    'currency',
    '"GHS"',
    'financial',
    'Default business currency.'
),
(
    'tax_enabled',
    'false',
    'financial',
    'Whether tax calculation is enabled.'
),
(
    'tax_rate',
    '0',
    'financial',
    'Tax percentage applied when tax is enabled.'
),

-- Receipt settings
(
    'receipt_header',
    '""',
    'receipt',
    'Additional text displayed at the top of receipts.'
),
(
    'receipt_footer',
    '"Thank you for shopping with us!"',
    'receipt',
    'Message displayed at the bottom of receipts.'
),
(
    'receipt_paper_size',
    '"80mm"',
    'receipt',
    'Thermal receipt paper width.'
),

-- Inventory settings
(
    'low_stock_threshold',
    '5',
    'inventory',
    'Default quantity threshold for low-stock warnings.'
),

-- Regional settings
(
    'business_timezone',
    '"Africa/Accra"',
    'regional',
    'Business timezone used for date and time presentation.'
)

ON CONFLICT (setting_key) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_system_settings_category
ON system_settings(category);