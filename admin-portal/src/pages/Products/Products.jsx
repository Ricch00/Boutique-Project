
import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Package,
  X,
  Edit
} from 'lucide-react';
import toast from 'react-hot-toast';

import productService from '../../services/productService';

const initialForm = {
  name: '',
  sku: '',
  categoryId: '',
  barcode: '',
  costPrice: '',
  sellingPrice: '',
  reorderLevel: '5',
  unit: 'pcs'
};

export default function Products() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(initialForm);

  const loadProducts = useCallback(async () => {
    try {
      const [productResponse, categoryResponse] = await Promise.all([
        productService.getProducts({ search, limit: 100 }),
        productService.getCategories()
      ]);

      const productData = productResponse.data;
      const categoryData = categoryResponse.data;

      const productList =
        productData.products ||
        productData.data?.products ||
        productData.data ||
        [];

      const categoryList =
        categoryData.categories ||
        categoryData.data?.categories ||
        categoryData.data ||
        [];

      setProducts(Array.isArray(productList) ? productList : []);
      setCategories(Array.isArray(categoryList) ? categoryList : []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load products.'
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadProducts();
  }, [loadProducts]);

  function updateField(field, value) {
    setForm((old) => ({ ...old, [field]: value }));
  }

  function openCreateForm() {
    setEditingId(null);
    setForm(initialForm);
    setShowForm(true);
  }

  function openEditForm(product) {
    setEditingId(product.id);

    setForm({
      name: product.name || '',
      sku: product.sku || '',
      categoryId: product.category?.id || product.category_id || '',
      barcode: product.barcode || '',
      costPrice: product.costPrice ?? product.cost_price ?? '',
      sellingPrice: product.sellingPrice ?? product.selling_price ?? '',
      reorderLevel: product.reorderLevel ?? product.reorder_level ?? '5',
      unit: product.unit || 'pcs'
    });

    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const costPrice = Number(form.costPrice);
    const sellingPrice = Number(form.sellingPrice);
    const reorderLevel = Number(form.reorderLevel);

    if (!form.name.trim()) {
      return toast.error('Product name is required.');
    }

    if (
      form.costPrice === '' ||
      form.sellingPrice === '' ||
      !Number.isFinite(costPrice) ||
      !Number.isFinite(sellingPrice) ||
      costPrice < 0 ||
      sellingPrice < 0
    ) {
      return toast.error('Enter valid product prices.');
    }

    if (!Number.isFinite(reorderLevel) || reorderLevel < 0) {
      return toast.error('Enter a valid reorder level.');
    }

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      categoryId: form.categoryId || null,
      barcode: form.barcode.trim() || null,
      costPrice,
      sellingPrice,
      reorderLevel,
      unit: form.unit.trim() || 'pcs'
    };

    try {
      setSaving(true);

      if (editingId) {
        await productService.updateProduct(editingId, payload);
        toast.success('Product updated successfully.');
      } else {
        await productService.createProduct(payload);
        toast.success('Product created successfully.');
      }

      setShowForm(false);
      setEditingId(null);
      setForm(initialForm);

      await loadProducts();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to save product.'
      );
    } finally {
      setSaving(false);
    }
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency: 'GHS'
    }).format(Number(value || 0));
  }

  return (
    <div className="products-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Product Management</h1>
          <p>Manage your boutique products, prices and categories.</p>
        </div>

        <button className="product-add-button" onClick={openCreateForm}>
          <Plus size={18} />
          Add Product
        </button>
      </div>

      <div className="product-summary">
        <div className="inventory-stat-icon">
          <Package size={22} />
        </div>
        <div>
          <span>Total products displayed</span>
          <h2>{products.length}</h2>
        </div>
      </div>

      <div className="inventory-table-card">
        <div className="inventory-table-heading">
          <div>
            <h2>Products</h2>
            <p>Search and manage registered products.</p>
          </div>

          <div className="product-toolbar">
            <div className="inventory-search">
              <Search size={18} />
              <input
                value={search}
                onChange={(event) => {
                  setLoading(true);
                  setSearch(event.target.value);
                }}
                placeholder="Search product or barcode..."
              />
            </div>

            <button
              className="inventory-refresh"
              onClick={() => {
                setLoading(true);
                void loadProducts();
              }}
              title="Refresh products"
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="inventory-loading">Loading products...</div>
        ) : products.length === 0 ? (
          <div className="inventory-empty">
            <Package size={35} />
            <h3>No products found</h3>
            <p>Add your first product to begin managing your catalogue.</p>
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Barcode</th>
                  <th>Category</th>
                  <th>Cost Price</th>
                  <th>Selling Price</th>
                  <th>Reorder Level</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td><strong>{product.name}</strong></td>
                    <td>{product.barcode || '—'}</td>
                    <td>{product.category?.name || product.category_name || 'Uncategorized'}</td>
                    <td>{formatCurrency(product.costPrice ?? product.cost_price)}</td>
                    <td>{formatCurrency(product.sellingPrice ?? product.selling_price)}</td>
                    <td>{product.reorderLevel ?? product.reorder_level}</td>
                    <td>
                      <span className={
                        (product.isActive ?? product.is_active)
                          ? 'inventory-status available'
                          : 'inventory-status low'
                      }>
                        {(product.isActive ?? product.is_active) ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <button
                        className="product-edit-button"
                        onClick={() => openEditForm(product)}
                        title="Edit product"
                      >
                        <Edit size={16} />
                        Edit
                      </button>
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
                <h2>{editingId ? 'Edit Product' : 'Add New Product'}</h2>
                <p>Enter the product information below.</p>
              </div>

              <button
                className="product-close-button"
                onClick={() => setShowForm(false)}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="inventory-form-grid">
                <label>
                  Product Name
                  <input
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    required
                    placeholder="e.g. Men's Polo Shirt"
                  />
                </label>

                <label>
                  SKU
                  <input
                    value={form.sku}
                    onChange={(e) => updateField('sku', e.target.value)}
                    required
                    maxLength={60}
                    placeholder="e.g. SHIRT-001"
                  />
                </label>

                <label>
                  Category
                  <select
                    value={form.categoryId}
                    onChange={(e) => updateField('categoryId', e.target.value)}
                  >
                    <option value="">Select category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Barcode
                  <input
                    value={form.barcode}
                    onChange={(e) => updateField('barcode', e.target.value)}
                    placeholder="Optional barcode"
                  />
                </label>

                <label>
                  Unit
                  <select
                    value={form.unit}
                    onChange={(e) => updateField('unit', e.target.value)}
                  >
                    <option value="pcs">Pieces</option>
                    <option value="pair">Pairs</option>
                    <option value="box">Boxes</option>
                    <option value="pack">Packs</option>
                    <option value="set">Sets</option>
                  </select>
                </label>

                <label>
                  Cost Price (GHS)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.costPrice}
                    onChange={(e) => updateField('costPrice', e.target.value)}
                    required
                  />
                </label>

                <label>
                  Selling Price (GHS)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.sellingPrice}
                    onChange={(e) => updateField('sellingPrice', e.target.value)}
                    required
                  />
                </label>

                <label>
                  Reorder Level
                  <input
                    type="number"
                    min="0"
                    step="0.001"
                    value={form.reorderLevel}
                    onChange={(e) => updateField('reorderLevel', e.target.value)}
                    required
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
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Update Product'
                      : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
