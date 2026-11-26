
import { useEffect, useState } from 'react';
import returnsService from '../../services/returnsService';
import { useAuth } from '../../context/AuthContext';

const paymentMethods = [
  { id: 1, name: 'Cash' },
  { id: 2, name: 'MTN Mobile Money' },
  { id: 3, name: 'Telecel Cash' },
  { id: 4, name: 'Card' },
  { id: 5, name: 'Bank Transfer' }
];

const initialForm = {
  reason: '',
  refundMethodId: '1'
};

function formatMoney(value) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS'
  }).format(Number(value || 0));
}

function getErrorMessage(error) {
  return error.response?.data?.message ||
    error.message ||
    'Something went wrong.';
}

export default function Returns() {
  const { user } = useAuth();
  const canCompleteRefund = user?.role === 'admin' || user?.role === 'manager';
  const [returns, setReturns] = useState([]);
  const [receiptNo, setReceiptNo] = useState('');
  const [sales, setSales] = useState([]);
  const [sale, setSale] = useState(null);
  const [items, setItems] = useState([]);
  const [selectedItems, setSelectedItems] = useState({});
  const [form, setForm] = useState(initialForm);

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [loadingSale, setLoadingSale] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadReturns = async () => {
    try {
      setLoading(true);
      const data = await returnsService.getReturns();
      setReturns(data.returns || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(loadReturns, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  const searchSales = async (event) => {
    event.preventDefault();

    setError('');
    setSuccess('');
    setSale(null);
    setItems([]);
    setSelectedItems({});
    setSales([]);

    if (receiptNo.trim().length < 2) {
      setError('Enter at least two characters of the receipt number.');
      return;
    }

    try {
      setSearching(true);

      const result = await returnsService.searchSales(receiptNo.trim());
      setSales(result.sales || []);

      if (!result.sales?.length) {
        setError('No completed sales found with that receipt number.');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  const selectSale = async (saleId) => {
    try {
      setError('');
      setSuccess('');
      setLoadingSale(true);

      const result = await returnsService.getSaleForReturn(saleId);

      setSale(result.sale);
      setItems(result.items || []);
      setSelectedItems({});
      setSales([]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingSale(false);
    }
  };

  const toggleItem = (itemId, checked) => {
    setSelectedItems((current) => {
      const updated = { ...current };

      if (checked) {
        updated[itemId] = {
          quantity: '1',
          restock: true
        };
      } else {
        delete updated[itemId];
      }

      return updated;
    });
  };

  const updateSelectedItem = (itemId, field, value) => {
    setSelectedItems((current) => ({
      ...current,
      [itemId]: {
        ...current[itemId],
        [field]: value
      }
    }));
  };

  const calculateRefund = () => {
    return items.reduce((total, item) => {
      const selected = selectedItems[item.sale_item_id];

      if (!selected) return total;

      const quantity = Number(selected.quantity);
      const soldQuantity = Number(item.sold_quantity);

      if (
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        quantity > Number(item.remaining_quantity)
      ) {
        return total;
      }

      const amount = Number(item.line_total) / soldQuantity * quantity;
      return total + amount;
    }, 0);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (!sale) {
      setError('Select a sale first.');
      return;
    }

    if (!form.reason.trim()) {
      setError('Enter a reason for the return.');
      return;
    }

    const returnedItems = Object.entries(selectedItems).map(
      ([saleItemId, selected]) => ({
        saleItemId,
        quantity: Number(selected.quantity),
        restock: selected.restock
      })
    );

    if (!returnedItems.length) {
      setError('Select at least one product to return.');
      return;
    }

    for (const item of returnedItems) {
      const originalItem = items.find(
        (entry) => entry.sale_item_id === item.saleItemId
      );

      if (
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > Number(originalItem?.remaining_quantity)
      ) {
        setError('Check the quantities entered. A quantity exceeds the remaining returnable amount.');
        return;
      }
    }

    try {
      setSubmitting(true);

      const result = await returnsService.createReturn({
        saleId: sale.id,
        reason: form.reason.trim(),
        refundMethodId: Number(form.refundMethodId),
        items: returnedItems
      });

      setSuccess(
        `Return ${result.return?.return_no || ''} recorded. Refund is pending confirmation.`
      );

      setSale(null);
      setItems([]);
      setSelectedItems({});
      setSales([]);
      setReceiptNo('');
      setForm(initialForm);

      await loadReturns();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteRefund = async (returnId) => {
    const confirmed = window.confirm(
      'Have you actually refunded the money to the customer? Only confirm if payment has been made.'
    );

    if (!confirmed) return;

    try {
      setError('');
      setSuccess('');

      await returnsService.completeRefund(returnId);

      setSuccess('Refund marked as completed.');
      await loadReturns();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="returns-page">
      <div className="page-header">
        <div>
          <h1>Returns & Refunds</h1>
          <p>Search receipts, select returned products and manage refunds.</p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={loadReturns}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="returns-alert returns-alert-error">
          {error}
        </div>
      )}

      {success && (
        <div className="returns-alert returns-alert-success">
          {success}
        </div>
      )}

      <section className="returns-panel">
        <div className="returns-panel-heading">
          <h2>Find original sale</h2>
          <p>Search using the receipt number printed on the customer's receipt.</p>
        </div>

        <form className="returns-search-form" onSubmit={searchSales}>
          <input
            type="text"
            value={receiptNo}
            onChange={(event) => setReceiptNo(event.target.value)}
            placeholder="Enter receipt number"
          />

          <button
            type="submit"
            className="btn btn-primary"
            disabled={searching}
          >
            {searching ? 'Searching...' : 'Search Receipt'}
          </button>
        </form>

        {sales.length > 0 && (
          <div className="returns-sale-results">
            <h3>Matching sales</h3>

            {sales.map((item) => (
              <div className="returns-sale-result" key={item.id}>
                <div>
                  <strong>{item.receipt_no}</strong>
                  <span>{new Date(item.created_at).toLocaleString()}</span>
                  <span>{formatMoney(item.total_amount)}</span>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => selectSale(item.id)}
                  disabled={loadingSale}
                >
                  Select Sale
                </button>
              </div>
            ))}
          </div>
        )}

        {loadingSale && <p>Loading sale details...</p>}
      </section>

      {sale && (
        <section className="returns-panel">
          <div className="returns-panel-heading">
            <h2>Selected sale</h2>
            <p>
              Receipt: <strong>{sale.receipt_no}</strong>
              {' · '}
              Total: <strong>{formatMoney(sale.total_amount)}</strong>
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="returns-table-wrapper">
              <table className="returns-table">
                <thead>
                  <tr>
                    <th>Select</th>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Sold</th>
                    <th>Returned</th>
                    <th>Remaining</th>
                    <th>Return Qty</th>
                    <th>Restock</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item) => {
                    const selected = selectedItems[item.sale_item_id];
                    const remaining = Number(item.remaining_quantity);

                    return (
                      <tr key={item.sale_item_id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={Boolean(selected)}
                            disabled={remaining <= 0}
                            onChange={(event) =>
                              toggleItem(item.sale_item_id, event.target.checked)
                            }
                          />
                        </td>

                        <td>{item.product_name}</td>
                        <td>{item.sku}</td>
                        <td>{item.sold_quantity}</td>
                        <td>{item.returned_quantity}</td>
                        <td>{item.remaining_quantity}</td>

                        <td>
                          {selected && (
                            <input
                              type="number"
                              min="0.001"
                              max={remaining}
                              step="0.001"
                              value={selected.quantity}
                              onChange={(event) =>
                                updateSelectedItem(
                                  item.sale_item_id,
                                  'quantity',
                                  event.target.value
                                )
                              }
                            />
                          )}
                        </td>

                        <td>
                          {selected && (
                            <input
                              type="checkbox"
                              checked={selected.restock}
                              onChange={(event) =>
                                updateSelectedItem(
                                  item.sale_item_id,
                                  'restock',
                                  event.target.checked
                                )
                              }
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="returns-form-grid returns-return-details">
              <div className="form-group">
                <label htmlFor="returnReason">Reason for return</label>
                <textarea
                  id="returnReason"
                  rows="3"
                  value={form.reason}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      reason: event.target.value
                    }))
                  }
                  placeholder="e.g. Wrong size, defective item..."
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="refundMethod">Refund method</label>
                <select
                  id="refundMethod"
                  value={form.refundMethodId}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      refundMethodId: event.target.value
                    }))
                  }
                >
                  {paymentMethods.map((method) => (
                    <option key={method.id} value={method.id}>
                      {method.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="returns-total">
              <span>Estimated refund</span>
              <strong>{formatMoney(calculateRefund())}</strong>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Processing Return...' : 'Confirm Return'}
            </button>
          </form>
        </section>
      )}

      <section className="returns-panel">
        <div className="returns-panel-heading">
          <h2>Return history</h2>
          <p>{returns.length} return record(s)</p>
        </div>

        {loading ? (
          <p className="returns-empty">Loading returns...</p>
        ) : returns.length === 0 ? (
          <p className="returns-empty">No returns recorded yet.</p>
        ) : (
          <div className="returns-table-wrapper">
            <table className="returns-table">
              <thead>
                <tr>
                  <th>Return No.</th>
                  <th>Receipt No.</th>
                  <th>Reason</th>
                  <th>Return Amount</th>
                  <th>Refunded</th>
                  <th>Pending</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {returns.map((item) => {
                  const pending = Number(item.pending_refund_amount || 0);

                  return (
                    <tr key={item.id}>
                      <td>{item.return_no}</td>
                      <td>{item.receipt_no}</td>
                      <td>{item.reason}</td>
                      <td>{formatMoney(item.refund_amount)}</td>
                      <td>{formatMoney(item.refunded_amount)}</td>
                      <td>{formatMoney(pending)}</td>
                      <td>
                        <span className={`returns-status status-${item.status}`}>
                          {item.status}
                        </span>
                      </td>
                      <td>{new Date(item.created_at).toLocaleDateString()}</td>
                      <td>
                        {pending > 0 && canCompleteRefund && (
                          <button
                            type="button"
                            className="btn btn-small btn-primary"
                            onClick={() => handleCompleteRefund(item.id)}
                          >
                            Confirm refund
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
