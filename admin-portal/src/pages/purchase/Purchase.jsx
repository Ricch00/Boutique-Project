
import { useCallback, useEffect, useState } from 'react';
import {
  Plus, Search, Eye, PackageCheck, Ban, X,
  RefreshCw, ShoppingCart
} from 'lucide-react';
import toast from 'react-hot-toast';

import purchaseService from '../../services/purchaseService';
import supplierService from '../../services/supplierService';
import productService from '../../services/productService';

const initialForm = {
  supplierId: '',
  referenceNo: '',
  notes: '',
  items: [{ productId: '', quantity: 1, unitCost: '' }]
};

export default function Purchases() {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 1
  });

  const [showForm, setShowForm] = useState(false);
  const [viewingPurchase, setViewingPurchase] = useState(null);
  const [purchaseItems, setPurchaseItems] = useState([]);
  const [form, setForm] = useState(initialForm);

  const loadPurchases = useCallback(async () => {
    try {
      setLoading(true);

      const response = await purchaseService.getPurchases({
        page,
        limit: 10,
        search
      });

      setPurchases(response.data.purchases || []);
      setPagination(response.data.pagination || {
        total: 0,
        totalPages: 1
      });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load purchases.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  async function loadFormData() {
    try {
      const [supplierResponse, productResponse] = await Promise.all([
        supplierService.getSuppliers({ page: 1, limit: 100 }),
        productService.getProducts({ page: 1, limit: 100 })
      ]);

      setSuppliers(supplierResponse.data.suppliers || []);

      setProducts(
        productResponse.data.products ||
        productResponse.data.data ||
        []
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load suppliers and products.'
      );
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPurchases();
    }, 300);

    return () => clearTimeout(timer);
  }, [loadPurchases]);

  function openCreateForm() {
    setForm(initialForm);
    setShowForm(true);
    loadFormData();
  }

  function closeForm() {
    setShowForm(false);
    setForm(initialForm);
  }

  function updateItem(index, field, value) {
    setForm(previous => ({
      ...previous,
      items: previous.items.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    }));
  }

  function addItem() {
    setForm(previous => ({
      ...previous,
      items: [
        ...previous.items,
        { productId: '', quantity: 1, unitCost: '' }
      ]
    }));
  }

  function removeItem(index) {
    setForm(previous => ({
      ...previous,
      items: previous.items.filter((_, itemIndex) => itemIndex !== index)
    }));
  }

  function calculateTotal() {
    return form.items.reduce((total, item) => {
      return total +
        (Number(item.quantity) * Number(item.unitCost || 0));
    }, 0);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (form.items.some(item =>
      !item.productId ||
      Number(item.quantity) <= 0 ||
      item.unitCost === '' ||
      !Number.isFinite(Number(item.unitCost)) ||
      Number(item.unitCost) < 0
    )) {
      toast.error('Complete all product, quantity and cost fields correctly.');
      return;
    }

    try {
      setSaving(true);

      await purchaseService.createPurchase({
        supplierId: form.supplierId || null,
        referenceNo: form.referenceNo || null,
        notes: form.notes || null,
        items: form.items.map(item => ({
          productId: item.productId,
          quantity: Number(item.quantity),
          unitCost: Number(item.unitCost)
        }))
      });

      toast.success('Purchase created successfully.');

      closeForm();
      await loadPurchases();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to create purchase.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function viewPurchase(id) {
    try {
      const response = await purchaseService.getPurchaseById(id);

      setViewingPurchase(response.data.purchase);
      setPurchaseItems(response.data.items || []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load purchase details.'
      );
    }
  }

  async function receivePurchase(purchase) {
    if (!window.confirm(
      `Receive purchase ${purchase.reference_no || purchase.id}? This will increase inventory stock.`
    )) return;

    try {
      await purchaseService.receivePurchase(purchase.id);

      toast.success('Purchase received. Inventory updated.');

      await loadPurchases();
      setViewingPurchase(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to receive purchase.'
      );
    }
  }

  async function cancelPurchase(purchase) {
    if (!window.confirm('Are you sure you want to cancel this draft purchase?')) {
      return;
    }

    try {
      await purchaseService.cancelPurchase(purchase.id);

      toast.success('Purchase cancelled successfully.');

      await loadPurchases();
      setViewingPurchase(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to cancel purchase.'
      );
    }
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency: 'GHS'
    }).format(Number(value || 0));
  }

  return (
    <div className="purchases-page">

      <div className="purchases-header">
        <div>
          <h1>Purchase Management</h1>
          <p>Create purchases and manage incoming stock.</p>
        </div>

        <button className="purchase-primary-btn" onClick={openCreateForm}>
          <Plus size={18} />
          New Purchase
        </button>
      </div>

      <div className="purchase-stat-card">
        <ShoppingCart size={22} />
        <div>
          <span>Total Purchases</span>
          <h2>{pagination.total}</h2>
        </div>
      </div>

      <div className="purchase-toolbar">
        <div className="purchase-search">
          <Search size={18} />
          <input
            placeholder="Search reference or supplier..."
            value={search}
            onChange={event => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>

        <button onClick={loadPurchases} className="purchase-refresh-btn">
          <RefreshCw size={17} />
        </button>
      </div>

      <div className="purchase-table-container">
        <table className="purchase-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Supplier</th>
              <th>Items</th>
              <th>Subtotal</th>
              <th>Status</th>
              <th>Date</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="7" className="purchase-empty">
                  Loading purchases...
                </td>
              </tr>
            ) : purchases.length === 0 ? (
              <tr>
                <td colSpan="7" className="purchase-empty">
                  No purchases found.
                </td>
              </tr>
            ) : purchases.map(purchase => (
              <tr key={purchase.id}>
                <td>{purchase.reference_no || purchase.id.slice(0, 8)}</td>
                <td>{purchase.supplier_name || 'No supplier'}</td>
                <td>{purchase.item_count}</td>
                <td>{formatCurrency(purchase.subtotal)}</td>
                <td>
                  <span className={`purchase-status ${purchase.status}`}>
                    {purchase.status}
                  </span>
                </td>
                <td>
                  {new Date(purchase.created_at).toLocaleDateString()}
                </td>
                <td>
                  <div className="purchase-actions">
                    <button
                      title="View purchase"
                      onClick={() => viewPurchase(purchase.id)}
                    >
                      <Eye size={17} />
                    </button>

                    {purchase.status === 'draft' && (
                      <>
                        <button
                          title="Receive stock"
                          onClick={() => receivePurchase(purchase)}
                        >
                          <PackageCheck size={17} />
                        </button>

                        <button
                          title="Cancel purchase"
                          onClick={() => cancelPurchase(purchase)}
                          className="purchase-danger"
                        >
                          <Ban size={17} />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="purchase-pagination">
        <span>
          Showing {purchases.length} of {pagination.total} purchases
        </span>

        <div>
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage(previous => previous - 1)}
          >
            Previous
          </button>

          <span>Page {page} of {Math.max(1, pagination.totalPages)}</span>

          <button
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage(previous => previous + 1)}
          >
            Next
          </button>
        </div>
      </div>

      {showForm && (
        <div className="purchase-modal-overlay">
          <div className="purchase-modal">
            <div className="purchase-modal-header">
              <div>
                <h2>Create Purchase</h2>
                <p>Add supplier and purchased products.</p>
              </div>
              <button onClick={closeForm}><X /></button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>Supplier</label>
              <select
                value={form.supplierId}
                onChange={event =>
                  setForm(previous => ({
                    ...previous,
                    supplierId: event.target.value
                  }))
                }
              >
                <option value="">Select supplier (optional)</option>
                {suppliers.map(supplier => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>

              <label>Supplier Reference Number</label>
              <input
                value={form.referenceNo}
                onChange={event =>
                  setForm(previous => ({
                    ...previous,
                    referenceNo: event.target.value
                  }))
                }
                maxLength={80}
                placeholder="Enter invoice or reference number"
              />

              <h3>Purchase Items</h3>

              {form.items.map((item, index) => (
                <div className="purchase-item-form" key={index}>
                  <label>Product</label>
                  <select
                    value={item.productId}
                    onChange={event =>
                      updateItem(index, 'productId', event.target.value)
                    }
                    required
                  >
                    <option value="">Select product</option>
                    {products.map(product => (
                      <option key={product.id} value={product.id}>
                        {product.name} ({product.sku})
                      </option>
                    ))}
                  </select>

                  <div className="purchase-item-fields">
                    <div>
                      <label>Quantity</label>
                      <input
                        type="number"
                        min="0.001"
                        step="0.001"
                        value={item.quantity}
                        onChange={event =>
                          updateItem(index, 'quantity', event.target.value)
                        }
                        required
                      />
                    </div>

                    <div>
                      <label>Unit Cost (GHS)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitCost}
                        onChange={event =>
                          updateItem(index, 'unitCost', event.target.value)
                        }
                        required
                      />
                    </div>

                    <button
                      type="button"
                      className="purchase-remove-item"
                      disabled={form.items.length === 1}
                      onClick={() => removeItem(index)}
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                className="purchase-add-item"
                onClick={addItem}
              >
                <Plus size={16} /> Add Another Product
              </button>

              <label>Notes</label>
              <textarea
                rows="3"
                value={form.notes}
                onChange={event =>
                  setForm(previous => ({
                    ...previous,
                    notes: event.target.value
                  }))
                }
                placeholder="Optional purchase notes"
              />

              <div className="purchase-total">
                <span>Estimated Subtotal</span>
                <strong>{formatCurrency(calculateTotal())}</strong>
              </div>

              <p className="purchase-draft-notice">
                This purchase will be saved as a draft. Stock will only
                increase after you receive the purchase.
              </p>

              <div className="purchase-form-actions">
                <button type="button" onClick={closeForm}>
                  Cancel
                </button>
                <button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Purchase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingPurchase && (
        <div className="purchase-modal-overlay">
          <div className="purchase-modal">
            <div className="purchase-modal-header">
              <div>
                <h2>Purchase Details</h2>
                <p>{viewingPurchase.reference_no || viewingPurchase.id}</p>
              </div>
              <button onClick={() => setViewingPurchase(null)}>
                <X />
              </button>
            </div>

            <div className="purchase-detail-info">
              <p><strong>Supplier:</strong> {viewingPurchase.supplier_name || 'No supplier'}</p>
              <p><strong>Status:</strong> {viewingPurchase.status}</p>
              <p><strong>Subtotal:</strong> {formatCurrency(viewingPurchase.subtotal)}</p>
              <p><strong>Notes:</strong> {viewingPurchase.notes || 'None'}</p>
            </div>

            <h3>Products</h3>

            <div className="purchase-detail-items">
              {purchaseItems.map(item => (
                <div key={item.id}>
                  <strong>{item.product_name}</strong>
                  <span>
                    {item.quantity} × {formatCurrency(item.unit_cost)}
                  </span>
                  <strong>{formatCurrency(item.line_total)}</strong>
                </div>
              ))}
            </div>

            {viewingPurchase.status === 'draft' && (
              <div className="purchase-form-actions">
                <button
                  onClick={() => cancelPurchase(viewingPurchase)}
                >
                  Cancel Purchase
                </button>
                <button
                  onClick={() => receivePurchase(viewingPurchase)}
                >
                  <PackageCheck size={16} /> Receive Stock
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
