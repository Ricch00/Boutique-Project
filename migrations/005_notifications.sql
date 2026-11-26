-- BoutiquePro
-- Migration 005: Notifications

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,

    type VARCHAR(30) NOT NULL DEFAULT 'info',

    reference_type VARCHAR(50),
    reference_id UUID,

    is_read BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,

    CONSTRAINT notifications_type_check
        CHECK (type IN (
            'info',
            'success',
            'warning',
            'error',
            'low_stock',
            'payment'
        ))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
ON notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
ON notifications(user_id, is_read)
WHERE is_read = FALSE;

CREATE INDEX IF NOT EXISTS idx_notifications_created
ON notifications(created_at DESC); 