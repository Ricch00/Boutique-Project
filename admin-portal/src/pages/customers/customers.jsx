
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Search,
  Plus,
  Users,
  Edit,
  Eye,
  X,
  Save,
  LoaderCircle,
  ReceiptText,
  Phone,
  Mail,
  CalendarDays
} from 'lucide-react';

import customerService from '../../services/customerService';

const emptyForm = {
  fullName: '',
  phone: '',
  email: '',
  notes: ''
};

const money = (value) =>
  new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS'
  }).format(Number(value || 0));

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString('en-GH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      })
    : '—';

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [purchases, setPurchases] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true);

      const response = await customerService.getCustomers({
        page,
        limit: 10,
        search: search.trim()
      });

      setCustomers(response.data.customers || []);
      setPagination(response.data.pagination || null);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to load customers.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCustomers();
    }, 300);

    return () => clearTimeout(timer);
  }, [loadCustomers]);

  function openCreateForm() {
    setEditingCustomer(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEditForm(customer) {
    setEditingCustomer(customer);
    setForm({
      fullName: customer.full_name || '',
      phone: customer.phone || '',
      email: customer.email || '',
      notes: customer.notes || ''
    });
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (form.fullName.trim().length < 2) {
      toast.error('Enter a valid customer name.');
      return;
    }

    try {
      setSaving(true);

      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        notes: form.notes.trim() || null
      };

      if (editingCustomer) {
        await customerService.updateCustomer(
          editingCustomer.id,
          payload
        );
        toast.success('Customer updated successfully.');
      } else {
        await customerService.createCustomer(payload);
        toast.success('Customer registered successfully.');
      }

      setShowForm(false);
      setForm(emptyForm);
      setEditingCustomer(null);
      await loadCustomers();
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to save customer.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function openCustomerDetails(customer) {
    try {
      setLoadingDetails(true);
      setSelectedCustomer(customer);

      const response = await customerService.getCustomerPurchases(
        customer.id
      );

      setPurchases(response.data.purchases || []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          'Unable to load customer purchase history.'
      );
      setSelectedCustomer(null);
    } finally {
      setLoadingDetails(false);
    }
  }

  if (selectedCustomer) {
    return (
      <div className="customers-page">
        <div className="customer-detail-heading">
          <div>
            <button
              className="customer-back-button"
              onClick={() => {
                setSelectedCustomer(null);
                setPurchases([]);
              }}
            >
              ← Back to customers
            </button>

            <h1>{selectedCustomer.full_name}</h1>
            <p>Customer profile and purchase history</p>
          </div>

          <button
            className="customer-primary-button"
            onClick={() => {
              setSelectedCustomer(null);
              openEditForm(selectedCustomer);
            }}
          >
            <Edit size={17} />
            Edit customer
          </button>
        </div>

        <div className="customer-profile-grid">
          <div className="customer-info-card">
            <h3>Customer information</h3>

            <div className="customer-info-row">
              <Phone size={18} />
              <div>
                <span>Phone number</span>
                <strong>{selectedCustomer.phone || 'Not provided'}</strong>
              </div>
            </div>

            <div className="customer-info-row">
              <Mail size={18} />
              <div>
                <span>Email address</span>
                <strong>{selectedCustomer.email || 'Not provided'}</strong>
              </div>
            </div>

            <div className="customer-info-row">
              <CalendarDays size={18} />
              <div>
                <span>Registered on</span>
                <strong>{formatDate(selectedCustomer.created_at)}</strong>
              </div>
            </div>

            <div className="customer-notes">
              <span>Notes</span>
              <p>{selectedCustomer.notes || 'No notes available.'}</p>
            </div>
          </div>

          <div className="customer-purchases-card">
            <h3>
              <ReceiptText size={19} />
              Purchase history
            </h3>

            {loadingDetails ? (
              <div className="customer-loading">
                <LoaderCircle className="spin" />
                Loading purchase history...
              </div>
            ) : purchases.length === 0 ? (
              <div className="customer-empty">
                <ReceiptText size={32} />
                <p>No purchases recorded for this customer.</p>
              </div>
            ) : (
              <div className="customer-purchases-list">
                {purchases.map((purchase) => (
                  <div className="purchase-row" key={purchase.id}>
                    <div>
                      <strong>{purchase.receipt_no}</strong>
                      <span>{formatDate(purchase.created_at)}</span>
                      <small>
                        {Number(purchase.total_items || 0)} item(s)
                      </small>
                    </div>

                    <div className="purchase-amount">
                      <strong>{money(purchase.total_amount)}</strong>
                      <span>{purchase.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="customers-page">
      <div className="customers-heading">
        <div>
          <h1>Customers</h1>
          <p>Manage customer records and shopping history.</p>
        </div>

        <button
          className="customer-primary-button"
          onClick={openCreateForm}
        >
          <Plus size={18} />
          Add customer
        </button>
      </div>

      <div className="customer-stat-card">
        <div className="customer-stat-icon">
          <Users size={25} />
        </div>
        <div>
          <span>Total customers</span>
          <strong>{pagination?.total ?? customers.length}</strong>
        </div>
      </div>

      <div className="customers-search">
        <Search size={19} />
        <input
          type="search"
          placeholder="Search by customer name, phone or email..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="customers-table-container">
        {loading ? (
          <div className="customer-loading">
            <LoaderCircle className="spin" />
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="customer-empty">
            <Users size={40} />
            <h3>No customers found</h3>
            <p>Register your first customer to get started.</p>
          </div>
        ) : (
          <table className="customers-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Date registered</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <strong>{customer.full_name}</strong>
                  </td>
                  <td>{customer.phone || '—'}</td>
                  <td>{customer.email || '—'}</td>
                  <td>{formatDate(customer.created_at)}</td>
                  <td>
                    <div className="customer-actions">
                      <button
                        title="View customer"
                        onClick={() => openCustomerDetails(customer)}
                      >
                        <Eye size={17} />
                      </button>

                      <button
                        title="Edit customer"
                        onClick={() => openEditForm(customer)}
                      >
                        <Edit size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination && (
        <div className="customer-pagination">
          <span>
            Page {pagination.page || page} of{' '}
            {pagination.totalPages || 1}
          </span>

          <div>
            <button
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>

            <button
              disabled={page >= (pagination.totalPages || 1)}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {showForm && (
        <div
          className="customer-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowForm(false);
            }
          }}
        >
          <form className="customer-modal" onSubmit={handleSubmit}>
            <div className="customer-modal-heading">
              <div>
                <h2>
                  {editingCustomer ? 'Edit customer' : 'Register customer'}
                </h2>
                <p>Enter the customer's information below.</p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={saving}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <label>
              Full name *
              <input
                type="text"
                value={form.fullName}
                onChange={(event) =>
                  setForm({ ...form, fullName: event.target.value })
                }
                placeholder="Enter full name"
                maxLength={150}
                required
              />
            </label>

            <label>
              Phone number
              <input
                type="tel"
                value={form.phone}
                onChange={(event) =>
                  setForm({ ...form, phone: event.target.value })
                }
                placeholder="e.g. 0241234567"
                maxLength={30}
              />
            </label>

            <label>
              Email address
              <input
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm({ ...form, email: event.target.value })
                }
                placeholder="customer@example.com"
                maxLength={255}
              />
            </label>

            <label>
              Notes
              <textarea
                value={form.notes}
                onChange={(event) =>
                  setForm({ ...form, notes: event.target.value })
                }
                placeholder="Additional customer information..."
                rows={3}
                maxLength={5000}
              />
            </label>

            <div className="customer-modal-actions">
              <button
                type="button"
                className="customer-cancel-button"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="customer-primary-button"
                disabled={saving}
              >
                {saving ? (
                  <LoaderCircle className="spin" size={17} />
                ) : (
                  <Save size={17} />
                )}
                {saving ? 'Saving...' : 'Save customer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
