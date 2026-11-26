CREATE INDEX IF NOT EXISTS idx_sale_items_sale
  ON sale_items(sale_id);

CREATE INDEX IF NOT EXISTS idx_expenses_branch_date
  ON expenses(branch_id, expense_date);

CREATE INDEX IF NOT EXISTS idx_sales_return_items_return
  ON sales_return_items(return_id);

CREATE INDEX IF NOT EXISTS idx_refunds_return_status_processed
  ON refunds(return_id, status, processed_at);
