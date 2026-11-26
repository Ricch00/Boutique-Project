
import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Truck,
  Edit,
  Eye,
  Ban,
  X,
  Mail,
  Phone,
  MapPin,
  UserRound,
  RefreshCw
} from 'lucide-react';

import toast from 'react-hot-toast';
import supplierService from '../../services/supplierService';
import { useAuth } from '../../context/AuthContext';

const emptyForm = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: ''
};

export default function Suppliers() {
  const { user } = useAuth();
  const canManageSuppliers = user?.role === 'admin' || user?.role === 'manager';
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 1
  });

  const [showForm, setShowForm] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [viewingSupplier, setViewingSupplier] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const loadSuppliers = useCallback(async () => {
    try {
      setLoading(true);

      const response = await supplierService.getSuppliers({
        page,
        limit: 10,
        search
      });

      setSuppliers(response.data.suppliers || []);
      setPagination(response.data.pagination || {
        total: 0,
        totalPages: 1
      });
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load suppliers.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSuppliers();
    }, 300);

    return () => clearTimeout(timer);
  }, [loadSuppliers]);

  function openCreateForm() {
    setEditingSupplier(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEditForm(supplier) {
    setEditingSupplier(supplier);

    setForm({
      name: supplier.name || '',
      contactPerson: supplier.contact_person || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || ''
    });

    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingSupplier(null);
    setForm(emptyForm);
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!form.name.trim()) {
      toast.error('Supplier name is required.');
      return;
    }

    try {
      setSaving(true);

      if (editingSupplier) {
        await supplierService.updateSupplier(
          editingSupplier.id,
          form
        );

        toast.success('Supplier updated successfully.');
      } else {
        await supplierService.createSupplier(form);

        toast.success('Supplier registered successfully.');
      }

      closeForm();
      await loadSuppliers();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to save supplier.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(supplier) {
    const confirmed = window.confirm(
      `Are you sure you want to deactivate ${supplier.name}?`
    );

    if (!confirmed) return;

    try {
      await supplierService.deactivateSupplier(supplier.id);

      toast.success('Supplier deactivated successfully.');

      if (suppliers.length === 1 && page > 1) {
        setPage((previous) => previous - 1);
      } else {
        await loadSuppliers();
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to deactivate supplier.'
      );
    }
  }

  return (
    <div className="suppliers-page">

      <div className="suppliers-header">
        <div>
          <h1>Supplier Management</h1>
          <p>Manage your boutique suppliers and supplier information.</p>
        </div>

        {canManageSuppliers && (
          <button
            className="supplier-primary-btn"
            onClick={openCreateForm}
          >
            <Plus size={18} />
            Add Supplier
          </button>
        )}
      </div>

      <div className="supplier-stats">
        <div className="supplier-stat-card">
          <div className="supplier-stat-icon">
            <Truck size={22} />
          </div>

          <div>
            <span>Total Active Suppliers</span>
            <h2>{pagination.total}</h2>
          </div>
        </div>
      </div>

      <div className="supplier-toolbar">
        <div className="supplier-search">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search supplier name, phone or email..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>

        <button
          className="supplier-refresh-btn"
          onClick={loadSuppliers}
          title="Refresh suppliers"
        >
          <RefreshCw size={17} />
        </button>
      </div>

      <div className="supplier-table-container">
        <table className="supplier-table">
          <thead>
            <tr>
              <th>Supplier</th>
              <th>Contact Person</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" className="supplier-empty">
                  Loading suppliers...
                </td>
              </tr>
            ) : suppliers.length === 0 ? (
              <tr>
                <td colSpan="6" className="supplier-empty">
                  No suppliers found.
                </td>
              </tr>
            ) : (
              suppliers.map((supplier) => (
                <tr key={supplier.id}>
                  <td>
                    <div className="supplier-name-cell">
                      <div className="supplier-avatar">
                        {supplier.name?.charAt(0).toUpperCase()}
                      </div>

                      <strong>{supplier.name}</strong>
                    </div>
                  </td>

                  <td>{supplier.contact_person || '—'}</td>
                  <td>{supplier.phone || '—'}</td>
                  <td>{supplier.email || '—'}</td>

                  <td>
                    <span className="supplier-status-active">
                      Active
                    </span>
                  </td>

                  <td>
                    <div className="supplier-actions">
                      <button
                        onClick={() => setViewingSupplier(supplier)}
                        title="View supplier"
                      >
                        <Eye size={17} />
                      </button>

                      {canManageSuppliers && (
                        <>
                          <button
                            onClick={() => openEditForm(supplier)}
                            title="Edit supplier"
                          >
                            <Edit size={17} />
                          </button>

                          <button
                            onClick={() => handleDeactivate(supplier)}
                            title="Deactivate supplier"
                            className="supplier-danger-action"
                          >
                            <Ban size={17} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="supplier-pagination">
        <span>
          Showing {suppliers.length} of {pagination.total} suppliers
        </span>

        <div>
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage((previous) => previous - 1)}
          >
            Previous
          </button>

          <span>
            Page {page} of {Math.max(1, pagination.totalPages)}
          </span>

          <button
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage((previous) => previous + 1)}
          >
            Next
          </button>
        </div>
      </div>

      {showForm && (
        <div className="supplier-modal-overlay">
          <div className="supplier-modal">

            <div className="supplier-modal-header">
              <div>
                <h2>
                  {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                </h2>
                <p>Enter the supplier's contact information.</p>
              </div>

              <button onClick={closeForm}>
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>Supplier Name *</label>
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Enter supplier name"
                required
                maxLength={150}
              />

              <label>Contact Person</label>
              <input
                name="contactPerson"
                value={form.contactPerson}
                onChange={handleChange}
                placeholder="Enter contact person's name"
                maxLength={120}
              />

              <label>Phone Number</label>
              <input
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="e.g. 0241234567"
                maxLength={30}
              />

              <label>Email Address</label>
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="supplier@example.com"
                maxLength={255}
              />

              <label>Address</label>
              <textarea
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="Enter supplier address"
                rows="3"
              />

              <div className="supplier-form-actions">
                <button
                  type="button"
                  className="supplier-cancel-btn"
                  onClick={closeForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="supplier-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingSupplier
                      ? 'Update Supplier'
                      : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingSupplier && (
        <div className="supplier-modal-overlay">
          <div className="supplier-modal">

            <div className="supplier-modal-header">
              <div>
                <h2>Supplier Details</h2>
                <p>Supplier contact information.</p>
              </div>

              <button onClick={() => setViewingSupplier(null)}>
                <X size={21} />
              </button>
            </div>

            <div className="supplier-details">
              <h2>{viewingSupplier.name}</h2>

              <p>
                <UserRound size={17} />
                {viewingSupplier.contact_person || 'No contact person'}
              </p>

              <p>
                <Phone size={17} />
                {viewingSupplier.phone || 'No phone number'}
              </p>

              <p>
                <Mail size={17} />
                {viewingSupplier.email || 'No email address'}
              </p>

              <p>
                <MapPin size={17} />
                {viewingSupplier.address || 'No address provided'}
              </p>

              <span className="supplier-status-active">
                {viewingSupplier.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
