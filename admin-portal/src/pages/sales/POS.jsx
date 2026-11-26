import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Banknote,
  LoaderCircle,
  CheckCircle2,
  UserRound,
  UserPlus
} from 'lucide-react';
import customerService from '../../services/customerService';
import salesService from '../../services/salesService';

const money = (value) =>
  new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS'
  }).format(Number(value || 0));

export default function POS() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState('0');
  const [cashReceived, setCashReceived] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [completedSale, setCompletedSale] = useState(null);
const [customers, setCustomers] = useState([]);
const [customerSearch, setCustomerSearch] = useState('');
const [selectedCustomer, setSelectedCustomer] = useState(null);
const [loadingCustomers, setLoadingCustomers] = useState(false);
const [showCustomerForm, setShowCustomerForm] = useState(false);
const [barcode, setBarcode] = useState('');
const [scanningBarcode, setScanningBarcode] = useState(false);
const barcodeInputRef = useRef(null);
const [newCustomer, setNewCustomer] = useState({
  fullName: '',
  phone: '',
  email: '',
  notes: ''
});
async function searchCustomers(searchTerm = '') {
  try {
    setLoadingCustomers(true);

    const response = await customerService.getCustomers({
      page: 1,
      limit: 10,
      search: searchTerm
    });

    setCustomers(response.data.customers || []);
  } catch (error) {
    toast.error(
      error.response?.data?.message || 'Unable to search customers.'
    );
  } finally {
    setLoadingCustomers(false);
  }
}

async function registerCustomerFromPOS(event) {
  event.preventDefault();

  try {
    const response = await customerService.createCustomer(newCustomer);
    const customer = response.data.customer;

    setSelectedCustomer(customer);
    setCustomerSearch('');
    setCustomers([]);
    setShowCustomerForm(false);

    setNewCustomer({
      fullName: '',
      phone: '',
      email: '',
      notes: ''
    });

    toast.success('Customer registered and selected.');
  } catch (error) {
    toast.error(
      error.response?.data?.message || 'Unable to register customer.'
    );
  }
}
  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + Number(item.selling_price) * Number(item.quantity),
        0
      ),
    [cart]
  );

  const discountAmount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - discountAmount);
  const received = Number(cashReceived) || 0;
  const change = Math.max(0, received - total);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProducts(search);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  async function loadProducts(searchTerm = '') {
    try {
      setLoadingProducts(true);
      const response = await salesService.searchProducts(searchTerm);
      setProducts(response.data.products || []);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to load products.'
      );
    } finally {
      setLoadingProducts(false);
    }
  }
  async function handleBarcodeScan(event) {
  event.preventDefault();

  const scannedBarcode = barcode.trim();

  if (!scannedBarcode || scanningBarcode) {
    return;
  }

  try {
    setScanningBarcode(true);

    const response = await salesService.getProductByBarcode(
      scannedBarcode
    );

    const product = response.data.product;

    // Convert the API response into the format expected by the POS cart.
    const posProduct = {
      ...product,
      selling_price:
        product.selling_price ?? product.sellingPrice,
      stock_quantity:
        product.stock_quantity ?? product.availableStock,
      availableQuantity:
        product.availableStock ?? product.stock_quantity
    };

    addToCart(posProduct);

    setBarcode('');
  } catch (error) {
    toast.error(
      error.response?.data?.message ||
      'Unable to find a product with this barcode.'
    );

    setBarcode('');
  } finally {
    setScanningBarcode(false);
    barcodeInputRef.current?.focus();
  }
}

  function addToCart(product) {
    const stock = Number(
      product.availableQuantity ??
      product.availableStock ??
      product.stock_quantity ??
      product.quantity ??
      0
    );

    if (stock <= 0) {
      toast.error('This product is out of stock.');
      return;
    }

    setCart((current) => {
      const existing = current.find(
        (item) => item.id === product.id
      );

      if (existing) {
        if (Number(existing.quantity) + 1 > stock) {
          toast.error('You cannot sell more than the available stock.');
          return current;
        }

        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: Number(item.quantity) + 1 }
            : item
        );
      }

      return [
        ...current,
        {
          ...product,
          availableQuantity: stock,
          quantity: 1
        }
      ];
    });
  }

  function updateQuantity(productId, newQuantity) {
    const item = cart.find((product) => product.id === productId);
    if (!item) return;

    const stock = Number(
      item.availableQuantity ??
      item.stock_quantity ??
      item.quantity_available ??
      0
    );

    if (newQuantity <= 0) {
      removeFromCart(productId);
      return;
    }

    if (newQuantity > stock) {
      toast.error('Quantity exceeds available stock.');
      return;
    }

    setCart((current) =>
      current.map((product) =>
        product.id === productId
          ? { ...product, quantity: newQuantity }
          : product
      )
    );
  }

  function removeFromCart(productId) {
    setCart((current) =>
      current.filter((item) => item.id !== productId)
    );
  }

  function resetSale() {
    setCart([]);
    setDiscount('0');
    setCashReceived('');
    setCompletedSale(null);
    setSelectedCustomer(null);
    setCustomerSearch('');
    setCustomers([]);
    setShowCustomerForm(false);
  }

  async function handleCheckout() {
    if (!cart.length) {
      toast.error('Add at least one product to the cart.');
      return;
    }

    if (discountAmount > subtotal) {
      toast.error('Discount cannot exceed the subtotal.');
      return;
    }

    if (received < total) {
      toast.error('Cash received is less than the total amount.');
      return;
    }

    const payload = {
      items: cart.map((item) => ({
        productId: item.id,
        quantity: Number(item.quantity)
      })),
      discountAmount,
      cashReceived: received,
      paymentMethodId: 1,
      customerId: selectedCustomer?.id || null
    };

    try {
      setCheckingOut(true);

      const response = await salesService.checkout(payload);
      const sale = response.data.sale;

      setCompletedSale(sale || response.data);
      toast.success(
        response.data.message || 'Sale completed successfully.'
      );

      setCart([]);
      setDiscount('0');
      setCashReceived('');
      setSelectedCustomer(null);
      setCustomerSearch('');
      setCustomers([]);
      setShowCustomerForm(false);

      await loadProducts(search);
      if (sale?.id) {
        navigate(`/receipts/${sale.id}?autoprint=1`);
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Checkout failed.'
      );
    } finally {
      setCheckingOut(false);
    }
  }

  if (completedSale) {
    return (
      <div className="pos-page">
        <div className="sale-success">
          <CheckCircle2 size={64} />
          <h2>Sale completed successfully!</h2>
          <p>Thank you for shopping with us.</p>

          <div className="success-details">
            <div>
              <span>Receipt number</span>
              <strong>
                {completedSale.receiptNo ||
                  completedSale.receipt_no ||
                  'Generated'}
              </strong>
            </div>
            <div>
              <span>Total paid</span>
              <strong>
                {money(
                  completedSale.totalAmount ??
                  completedSale.total_amount ??
                  total
                )}
              </strong>
            </div>
            <div>
              <span>Change</span>
              <strong>
                {money(
                  completedSale.change ??
                  completedSale.changeDue ??
                  0
                )}
              </strong>
            </div>
          </div>

          <button className="primary-button" onClick={resetSale}>
            <Plus size={18} />
            New sale
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pos-page">
      <div className="page-heading">
        <div>
          <h1>Point of Sale</h1>
          <p>Search products and process customer purchases.</p>
        </div>
      </div>

      <div className="pos-layout">
        <section className="pos-products">
          <div className="pos-search">
            <Search size={20} />
            <input
              type="search"
              placeholder="Search by product name, SKU or barcode..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <form
  className="pos-search barcode-scanner"
  onSubmit={handleBarcodeScan}
>
  <input
    ref={barcodeInputRef}
    type="text"
    value={barcode}
    onChange={(event) => setBarcode(event.target.value)}
    placeholder="Scan product barcode and press Enter..."
    autoComplete="off"
    disabled={scanningBarcode}
  />

  <button type="submit" disabled={scanningBarcode || !barcode.trim()}>
    {scanningBarcode ? (
      <LoaderCircle className="spin" size={18} />
    ) : (
      'Scan'
    )}
  </button>
</form>

          <div className="product-results">
            {loadingProducts ? (
              <div className="pos-message">
                <LoaderCircle className="spin" size={28} />
                <p>Loading products...</p>
              </div>
            ) : products.length === 0 ? (
              <div className="pos-message">
                <ShoppingCart size={32} />
                <p>No products found.</p>
              </div>
            ) : (
              <div className="pos-product-grid">
                {products.map((product) => {
                  const stock = Number(
                    product.stock_quantity ?? product.quantity ?? 0
                  );

                  return (
                    <button
                      type="button"
                      className="pos-product-card"
                      key={product.id}
                      onClick={() => addToCart(product)}
                      disabled={stock <= 0}
                    >
                      <span className="product-card-name">
                        {product.name}
                      </span>
                      <span className="product-card-sku">
                        SKU: {product.sku}
                      </span>
                      <strong>
                        {money(product.selling_price)}
                      </strong>
                      <span className={stock > 0 ? 'stock-good' : 'stock-empty'}>
                        {stock > 0 ? `${stock} available` : 'Out of stock'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="pos-cart">
          <div className="cart-heading">

<div className="pos-customer-section">
  <div className="pos-customer-title">
    <UserRound size={18} />
    <strong>Customer</strong>
  </div>

  {selectedCustomer ? (
    <div className="selected-customer">
      <div>
        <strong>{selectedCustomer.full_name || selectedCustomer.fullName}</strong>
        <span>
          {selectedCustomer.phone || 'No phone number'}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setSelectedCustomer(null)}
      >
        Change
      </button>
    </div>
  ) : (
    <>
      <input
        type="search"
        className="customer-search-input"
        placeholder="Search customer by name or phone..."
        value={customerSearch}
        onChange={(event) => {
          const value = event.target.value;
          setCustomerSearch(value);

          if (value.trim().length >= 2) {
            searchCustomers(value.trim());
          } else {
            setCustomers([]);
          }
        }}
      />

      {loadingCustomers && (
        <p className="customer-search-message">Searching...</p>
      )}

      {customers.length > 0 && (
        <div className="customer-search-results">
          {customers.map((customer) => (
            <button
              type="button"
              key={customer.id}
              onClick={() => {
                setSelectedCustomer(customer);
                setCustomerSearch('');
                setCustomers([]);
              }}
            >
              <strong>{customer.full_name}</strong>
              <span>{customer.phone || customer.email || 'No contact details'}</span>
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        className="quick-add-customer"
        onClick={() => setShowCustomerForm(true)}
      >
        <UserPlus size={16} />
        Register new customer
      </button>
    </>
  )}
</div>

{showCustomerForm && (
  <div className="pos-customer-form">
    <h3>Register customer</h3>

    <form onSubmit={registerCustomerFromPOS}>
      <input
        type="text"
        placeholder="Customer full name"
        value={newCustomer.fullName}
        onChange={(event) =>
          setNewCustomer({
            ...newCustomer,
            fullName: event.target.value
          })
        }
        required
        minLength={2}
        maxLength={150}
      />

      <input
        type="tel"
        placeholder="Phone number"
        value={newCustomer.phone}
        onChange={(event) =>
          setNewCustomer({
            ...newCustomer,
            phone: event.target.value
          })
        }
        maxLength={30}
      />

      <input
        type="email"
        placeholder="Email address (optional)"
        value={newCustomer.email}
        onChange={(event) =>
          setNewCustomer({
            ...newCustomer,
            email: event.target.value
          })
        }
        maxLength={255}
      />

      <div className="pos-customer-form-actions">
        <button
          type="button"
          onClick={() => setShowCustomerForm(false)}
        >
          Cancel
        </button>

        <button type="submit">
          Register and select
        </button>
      </div>
    </form>
  </div>
)}

            <h2>
              <ShoppingCart size={21} />
              Current sale
            </h2>
            <span>{cart.length} item(s)</span>
          </div>

          <div className="cart-items">
            {cart.length === 0 ? (
              <div className="empty-cart">
                <ShoppingCart size={38} />
                <p>Your cart is empty.</p>
                <span>Select products to begin a sale.</span>
              </div>
            ) : (
              cart.map((item) => (
                <div className="cart-item" key={item.id}>
                  <div className="cart-item-info">
                    <strong>{item.name}</strong>
                    <span>{money(item.selling_price)} each</span>
                  </div>

                  <div className="quantity-controls">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.id, Number(item.quantity) - 1)
                      }
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(item.id, Number(item.quantity) + 1)
                      }
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <strong className="cart-line-total">
                    {money(
                      Number(item.selling_price) * Number(item.quantity)
                    )}
                  </strong>

                  <button
                    type="button"
                    className="remove-item"
                    onClick={() => removeFromCart(item.id)}
                    aria-label="Remove product"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="cart-summary">
            <div className="summary-line">
              <span>Subtotal</span>
              <strong>{money(subtotal)}</strong>
            </div>

            <label className="discount-field">
              <span>Discount (GHS)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
              />
            </label>

            <div className="summary-line total-line">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>

            <label className="discount-field">
              <span>Cash received (GHS)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cashReceived}
                onChange={(event) => setCashReceived(event.target.value)}
                placeholder="Enter amount received"
              />
            </label>

            <div className="summary-line change-line">
              <span>Change due</span>
              <strong>{money(change)}</strong>
            </div>

            <button
              type="button"
              className="checkout-button"
              onClick={handleCheckout}
              disabled={checkingOut || cart.length === 0}
            >
              {checkingOut ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <Banknote size={18} />
              )}
              {checkingOut ? 'Processing...' : 'Complete cash sale'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
