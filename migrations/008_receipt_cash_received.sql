ALTER TABLE sales
ADD COLUMN cash_received NUMERIC(14, 2)
CHECK (cash_received IS NULL OR cash_received >= 0);
