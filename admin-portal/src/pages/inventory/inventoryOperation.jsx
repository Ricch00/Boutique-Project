
import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowLeftRight, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';

import api from '../../services/api';
import inventoryService from '../../services/InventoryServices';
import branchService from '../../services/branchService';
import { useAuth } from '../../context/AuthContext';

const emptyForm = {
  branchId: '',
  productId: '',
  quantity: '',
  unitCost: '',
  referenceNo: '',
  note: ''
};

export default function InventoryOperations() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('receive');
  const [branches, setBranches] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [receiveForm, setReceiveForm] = useState({
    ...emptyForm
  });

  const [adjustForm, setAdjustForm] = useState({
    ...emptyForm,
    quantityChange: '',
    note: ''
  });

  const [transferForm, setTransferForm] = useState({
    fromBranchId: '',
    toBranchId: '',
    productId: '',
    quantity: '',
    note: ''
  });

  useEffect(() => {
    let active = true;

    Promise.all([
      branchService.getBranches(),
      api.get('/products', { params: { limit: 200 } })
    ])
      .then(([branchResponse, productResponse]) => {
        if (!active) return;

        const branchData = branchResponse.data;
        const productData = productResponse.data;

        const branchList =
          branchData.branches ||
          branchData.data?.branches ||
          [];

        const productList =
          productData.products ||
          productData.data?.products ||
          productData.data ||
          [];

        setBranches(Array.isArray(branchList) ? branchList : []);
        setProducts(Array.isArray(productList) ? productList : []);

        if (branchList.length > 0) {
          const assignedBranch = user?.role === 'admin'
            ? branchList[0]
            : branchList.find((branch) => branch.id === user?.branchId);
          const destinationBranch = branchList.find(
            (branch) => branch.id !== assignedBranch?.id
          );

          setReceiveForm((old) => ({
            ...old,
            branchId: old.branchId || assignedBranch?.id || ''
          }));

          setAdjustForm((old) => ({
            ...old,
            branchId: old.branchId || assignedBranch?.id || ''
          }));

          setTransferForm((old) => ({
            ...old,
            fromBranchId: old.fromBranchId || assignedBranch?.id || '',
            toBranchId: old.toBranchId || destinationBranch?.id || ''
          }));
        }
      })
      .catch((error) => {
        if (!active) return;

        toast.error(
          error.response?.data?.message ||
          'Unable to load branches and products.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, refreshKey]);

  function updateReceive(field, value) {
    setReceiveForm((old) => ({ ...old, [field]: value }));
  }

  function updateAdjust(field, value) {
    setAdjustForm((old) => ({ ...old, [field]: value }));
  }

  function updateTransfer(field, value) {
    setTransferForm((old) => ({ ...old, [field]: value }));
  }

  async function handleReceive(event) {
    event.preventDefault();

    if (!receiveForm.branchId || !receiveForm.productId) {
      return toast.error('Select a branch and product.');
    }

    if (Number(receiveForm.quantity) <= 0) {
      return toast.error('Enter a quantity greater than zero.');
    }

    if (receiveForm.unitCost === '' || Number(receiveForm.unitCost) < 0) {
      return toast.error('Enter a valid unit cost.');
    }

    try {
      setSaving(true);

      await inventoryService.receiveStock({
        branchId: receiveForm.branchId,
        referenceNo: receiveForm.referenceNo || undefined,
        notes: receiveForm.note,
        items: [
          {
            productId: receiveForm.productId,
            quantity: Number(receiveForm.quantity),
            unitCost: Number(receiveForm.unitCost)
          }
        ]
      });

      toast.success('Stock received successfully.');

      setReceiveForm((old) => ({
        ...emptyForm,
        branchId: old.branchId
      }));
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to receive stock.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAdjustment(event) {
    event.preventDefault();

    const quantityChange = Number(adjustForm.quantityChange);

    if (!adjustForm.branchId || !adjustForm.productId) {
      return toast.error('Select a branch and product.');
    }

    if (!Number.isFinite(quantityChange) || quantityChange === 0) {
      return toast.error('Adjustment quantity cannot be zero.');
    }

    try {
      setSaving(true);

      await inventoryService.adjustStock({
        branchId: adjustForm.branchId,
        productId: adjustForm.productId,
        quantityChange,
        note: adjustForm.note
      });

      toast.success('Stock adjustment completed.');

      setAdjustForm((old) => ({
        ...emptyForm,
        branchId: old.branchId
      }));
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to adjust stock.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleTransfer(event) {
    event.preventDefault();

    if (
      !transferForm.fromBranchId ||
      !transferForm.toBranchId ||
      !transferForm.productId
    ) {
      return toast.error('Select both branches and a product.');
    }

    if (transferForm.fromBranchId === transferForm.toBranchId) {
      return toast.error('The source and destination branches must differ.');
    }

    if (Number(transferForm.quantity) <= 0) {
      return toast.error('Enter a quantity greater than zero.');
    }

    try {
      setSaving(true);

      await inventoryService.transferStock({
        fromBranchId: transferForm.fromBranchId,
        toBranchId: transferForm.toBranchId,
        productId: transferForm.productId,
        quantity: Number(transferForm.quantity),
        note: transferForm.note
      });

      toast.success('Stock transferred successfully.');

      setTransferForm((old) => ({
        ...old,
        productId: '',
        quantity: '',
        note: ''
      }));
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to transfer stock.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="inventory-loading">Loading inventory options...</div>;
  }

  const branchOptions = branches.map((branch) => ({
    id: branch.id,
    name: branch.name
  }));
  const assignedBranchOptions = user?.role === 'admin'
    ? branchOptions
    : branchOptions.filter((branch) => branch.id === user?.branchId);
  const canTransfer = user?.role === 'admin' || user?.role === 'manager';
  const visibleTab = !canTransfer && activeTab === 'transfer'
    ? 'receive'
    : activeTab;

  const productOptions = products.map((product) => ({
    id: product.id || product.product_id,
    name: product.name || product.product_name
  })).filter((product) => product.id && product.name);

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Inventory Operations</h1>
          <p>
            {canTransfer
              ? 'Receive, adjust and transfer stock between branches.'
              : 'Receive and adjust stock for your assigned branch.'}
          </p>
        </div>
      </div>

      <div className="inventory-tabs">
        <button
          className={visibleTab === 'receive' ? 'active' : ''}
          onClick={() => setActiveTab('receive')}
        >
          <ArrowDownToLine size={17} />
          Receive Stock
        </button>

        <button
          className={visibleTab === 'adjust' ? 'active' : ''}
          onClick={() => setActiveTab('adjust')}
        >
          <SlidersHorizontal size={17} />
          Adjust Stock
        </button>

        {canTransfer && (
          <button
            className={visibleTab === 'transfer' ? 'active' : ''}
            onClick={() => setActiveTab('transfer')}
          >
            <ArrowLeftRight size={17} />
            Transfer Stock
          </button>
        )}
      </div>

      {branches.length === 0 || productOptions.length === 0 ? (
        <div className="inventory-empty">
          <h3>Setup required</h3>
          <p>
            Add at least one active branch and one product before
            recording inventory operations.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setRefreshKey((key) => key + 1);
            }}
          >
            Refresh options
          </button>
        </div>
      ) : (
        <div className="inventory-form-card">
          {visibleTab === 'receive' && (
            <form onSubmit={handleReceive}>
              <h2>Receive New Stock</h2>
              <p>Record goods received from a supplier.</p>

              <div className="inventory-form-grid">
                <label>
                  Branch
                  <select
                    value={receiveForm.branchId}
                    onChange={(e) => updateReceive('branchId', e.target.value)}
                    required
                  >
                    {assignedBranchOptions.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Product
                  <select
                    value={receiveForm.productId}
                    onChange={(e) => updateReceive('productId', e.target.value)}
                    required
                  >
                    <option value="">Select product</option>
                    {productOptions.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Quantity received
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={receiveForm.quantity}
                    onChange={(e) => updateReceive('quantity', e.target.value)}
                    required
                  />
                </label>

                <label>
                  Unit cost (GHS)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={receiveForm.unitCost}
                    onChange={(e) => updateReceive('unitCost', e.target.value)}
                    required
                  />
                </label>

                <label>
                  Purchase reference
                  <input
                    value={receiveForm.referenceNo}
                    onChange={(e) => updateReceive('referenceNo', e.target.value)}
                    placeholder="Optional reference number"
                  />
                </label>

                <label>
                  Notes
                  <input
                    value={receiveForm.note}
                    onChange={(e) => updateReceive('note', e.target.value)}
                    placeholder="Optional notes"
                  />
                </label>
              </div>

              <button className="inventory-submit" disabled={saving}>
                {saving ? 'Processing...' : 'Receive Stock'}
              </button>
            </form>
          )}

          {visibleTab === 'adjust' && (
            <form onSubmit={handleAdjustment}>
              <h2>Adjust Stock Quantity</h2>
              <p>
                Use a positive quantity to add stock and a negative
                quantity to remove stock.
              </p>

              <div className="inventory-form-grid">
                <label>
                  Branch
                  <select
                    value={adjustForm.branchId}
                    onChange={(e) => updateAdjust('branchId', e.target.value)}
                    required
                  >
                    {assignedBranchOptions.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Product
                  <select
                    value={adjustForm.productId}
                    onChange={(e) => updateAdjust('productId', e.target.value)}
                    required
                  >
                    <option value="">Select product</option>
                    {productOptions.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Quantity change (+ or -)
                  <input
                    type="number"
                    step="0.001"
                    value={adjustForm.quantityChange}
                    onChange={(e) => updateAdjust('quantityChange', e.target.value)}
                    placeholder="Example: -2 or 10"
                    required
                  />
                </label>

                <label>
                  Reason / Notes
                  <input
                    value={adjustForm.note}
                    onChange={(e) => updateAdjust('note', e.target.value)}
                    placeholder="Damaged, missing, stock correction..."
                    required
                  />
                </label>
              </div>

              <button className="inventory-submit" disabled={saving}>
                {saving ? 'Processing...' : 'Save Adjustment'}
              </button>
            </form>
          )}

          {canTransfer && visibleTab === 'transfer' && (
            <form onSubmit={handleTransfer}>
              <h2>Transfer Stock</h2>
              <p>Move available stock from one branch to another.</p>

              <div className="inventory-form-grid">
                <label>
                  From Branch
                  <select
                    value={transferForm.fromBranchId}
                    onChange={(e) => updateTransfer('fromBranchId', e.target.value)}
                    required
                  >
                    <option value="">Select source branch</option>
                    {assignedBranchOptions.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  To Branch
                  <select
                    value={transferForm.toBranchId}
                    onChange={(e) => updateTransfer('toBranchId', e.target.value)}
                    required
                  >
                    <option value="">Select destination branch</option>
                    {branchOptions.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Product
                  <select
                    value={transferForm.productId}
                    onChange={(e) => updateTransfer('productId', e.target.value)}
                    required
                  >
                    <option value="">Select product</option>
                    {productOptions.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Quantity to transfer
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={transferForm.quantity}
                    onChange={(e) => updateTransfer('quantity', e.target.value)}
                    required
                  />
                </label>

                <label className="full-width">
                  Notes
                  <input
                    value={transferForm.note}
                    onChange={(e) => updateTransfer('note', e.target.value)}
                    placeholder="Optional transfer notes"
                  />
                </label>
              </div>

              <button className="inventory-submit" disabled={saving}>
                {saving ? 'Processing...' : 'Transfer Stock'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
