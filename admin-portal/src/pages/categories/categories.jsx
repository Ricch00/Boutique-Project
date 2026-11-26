
import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, RefreshCw, Tags, X } from 'lucide-react';
import toast from 'react-hot-toast';

import productService from '../../services/productService';

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: ''
  });

  const loadCategories = useCallback(async () => {
    try {
      const response = await productService.getCategories();
      const data = response.data;

      const rows =
        data.categories ||
        data.data?.categories ||
        data.data ||
        [];

      setCategories(Array.isArray(rows) ? rows : []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load categories.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadCategories();
  }, [loadCategories]);

  const filteredCategories = categories.filter((category) => {
    const name = (category.name || '').toLowerCase();
    return name.includes(search.toLowerCase());
  });

  async function handleSubmit(event) {
    event.preventDefault();

    const name = form.name.trim();

    if (!name) {
      return toast.error('Enter a category name.');
    }

    const duplicate = categories.some(
      (category) =>
        category.name?.trim().toLowerCase() === name.toLowerCase()
    );

    if (duplicate) {
      return toast.error('A category with this name already exists.');
    }

    try {
      setSaving(true);

      await productService.createCategory({
        name,
        description: form.description.trim() || null
      });

      toast.success('Category created successfully.');

      setForm({ name: '', description: '' });
      setShowForm(false);

      await loadCategories();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to create category.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="products-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Product Categories</h1>
          <p>Organize your boutique products into categories.</p>
        </div>

        <button
          className="product-add-button"
          onClick={() => setShowForm(true)}
        >
          <Plus size={18} />
          Add Category
        </button>
      </div>

      <div className="product-summary">
        <div className="inventory-stat-icon">
          <Tags size={22} />
        </div>
        <div>
          <span>Total categories</span>
          <h2>{categories.length}</h2>
        </div>
      </div>

      <div className="inventory-table-card">
        <div className="inventory-table-heading">
          <div>
            <h2>Categories</h2>
            <p>Manage the categories used in your product catalogue.</p>
          </div>

          <div className="product-toolbar">
            <div className="inventory-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search categories..."
              />
            </div>

            <button
              className="inventory-refresh"
              onClick={() => {
                setLoading(true);
                void loadCategories();
              }}
              title="Refresh"
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="inventory-loading">Loading categories...</div>
        ) : filteredCategories.length === 0 ? (
          <div className="inventory-empty">
            <Tags size={35} />
            <h3>No categories found</h3>
            <p>Create a category such as Shirts, Trousers, Shoes or Accessories.</p>
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Description</th>
                  <th>Created</th>
                </tr>
              </thead>

              <tbody>
                {filteredCategories.map((category) => (
                  <tr key={category.id}>
                    <td><strong>{category.name}</strong></td>
                    <td>{category.description || '—'}</td>
                    <td>
                      {category.created_at
                        ? new Date(category.created_at).toLocaleDateString('en-GH')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div className="product-modal-overlay">
          <div className="product-modal">
            <div className="product-modal-heading">
              <div>
                <h2>Add Category</h2>
                <p>Create a new product category.</p>
              </div>

              <button
                type="button"
                className="product-close-button"
                onClick={() => setShowForm(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="inventory-form-grid">
                <label className="full-width">
                  Category Name
                  <input
                    value={form.name}
                    onChange={(event) =>
                      setForm((old) => ({ ...old, name: event.target.value }))
                    }
                    placeholder="e.g. Shoes"
                    maxLength={100}
                    required
                  />
                </label>

                <label className="full-width">
                  Description
                  <textarea
                    value={form.description}
                    onChange={(event) =>
                      setForm((old) => ({
                        ...old,
                        description: event.target.value
                      }))
                    }
                    placeholder="Optional category description"
                    rows={3}
                  />
                </label>
              </div>

              <div className="product-modal-actions">
                <button
                  type="button"
                  className="product-cancel-button"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="inventory-submit"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
