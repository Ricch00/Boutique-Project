
import { useEffect, useState } from 'react';
import inventoryAdjustmentsService from '../services/inventoryAdjustmentsService';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function InventoryAdjustments() {
    const { user } = useAuth();
    const canPostAdjustments = user?.role === 'admin' || user?.role === 'manager';
    const [adjustments, setAdjustments] = useState([]);
    const [products, setProducts] = useState([]);
    const [items, setItems] = useState([]);
    const [reason, setReason] = useState('');
    const [selectedAdjustment, setSelectedAdjustment] = useState(null);
    const [details, setDetails] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const [productId, setProductId] = useState('');
    const [countedQuantity, setCountedQuantity] = useState('');
    const [itemNote, setItemNote] = useState('');

    useEffect(() => {
        loadPage();
    }, []);

    async function loadPage() {
        setLoading(true);
        setError('');

        try {
            const [adjustmentData, productResponse] = await Promise.all([
                inventoryAdjustmentsService.getAll(),
                api.get('/products')
            ]);

            setAdjustments(adjustmentData.adjustments || []);

            const productData = productResponse.data;
            const productList = Array.isArray(productData)
                ? productData
                : productData.products || productData.data || [];

            setProducts(productList);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to load stocktaking information.'
            );
        } finally {
            setLoading(false);
        }
    }

    function addItem() {
        setError('');

        if (!productId) {
            setError('Please select a product.');
            return;
        }

        if (countedQuantity === '' ||
            !Number.isFinite(Number(countedQuantity)) ||
            Number(countedQuantity) < 0) {
            setError('Enter a valid physical stock quantity.');
            return;
        }

        if (items.some(item => item.productId === productId)) {
            setError('This product has already been added.');
            return;
        }

        const product = products.find(p => p.id === productId);

        setItems(previous => [
            ...previous,
            {
                productId,
                productName: product?.name || 'Selected product',
                countedQuantity,
                note: itemNote
            }
        ]);

        setProductId('');
        setCountedQuantity('');
        setItemNote('');
    }

    function removeItem(productIdToRemove) {
        setItems(previous =>
            previous.filter(item => item.productId !== productIdToRemove)
        );
    }

    async function createDraft() {
        setError('');
        setSuccess('');

        if (!reason.trim()) {
            setError('Enter a reason for this stocktaking.');
            return;
        }

        if (items.length === 0) {
            setError('Add at least one product.');
            return;
        }

        setSaving(true);

        try {
            await inventoryAdjustmentsService.create({
                reason,
                items: items.map(item => ({
                    productId: item.productId,
                    countedQuantity: Number(item.countedQuantity),
                    note: item.note
                }))
            });

            setSuccess('Stocktaking draft created successfully.');
            setReason('');
            setItems([]);
            await loadPage();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Could not create stocktaking draft.'
            );
        } finally {
            setSaving(false);
        }
    }

    async function viewDetails(id) {
        setError('');

        try {
            const result = await inventoryAdjustmentsService.getById(id);
            setSelectedAdjustment(result.adjustment);
            setDetails(result.items || []);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to load adjustment details.'
            );
        }
    }

    async function postAdjustment(id) {
        const confirmed = window.confirm(
            'Post this stocktaking adjustment? This will permanently update stock balances.'
        );

        if (!confirmed) return;

        setSaving(true);
        setError('');
        setSuccess('');

        try {
            await inventoryAdjustmentsService.post(id);
            setSuccess('Stock adjustment posted successfully.');
            setSelectedAdjustment(null);
            setDetails([]);
            await loadPage();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to post stock adjustment.'
            );
        } finally {
            setSaving(false);
        }
    }

    async function cancelAdjustment(id) {
        const confirmed = window.confirm(
            'Are you sure you want to cancel this draft?'
        );

        if (!confirmed) return;

        setSaving(true);
        setError('');
        setSuccess('');

        try {
            await inventoryAdjustmentsService.cancel(id);
            setSuccess('Stocktaking draft cancelled.');
            setSelectedAdjustment(null);
            setDetails([]);
            await loadPage();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to cancel this draft.'
            );
        } finally {
            setSaving(false);
        }
    }

    const inputStyle = {
        width: '100%',
        padding: '11px 12px',
        border: '1px solid #d1d5db',
        borderRadius: '7px',
        fontSize: '14px',
        boxSizing: 'border-box'
    };

    const buttonStyle = {
        padding: '10px 16px',
        border: 'none',
        borderRadius: '7px',
        cursor: 'pointer',
        fontWeight: 600
    };

    if (loading) {
        return <div style={{ padding: 24 }}>Loading stocktaking...</div>;
    }

    return (
        <div style={{ padding: 24, maxWidth: 1400, margin: '0 auto' }}>
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
                marginBottom: 24
            }}>
                <div>
                    <h2 style={{ margin: 0 }}>Stocktaking & Adjustments</h2>
                    <p style={{ color: '#6b7280' }}>
                        Compare physical stock with recorded inventory.
                    </p>
                </div>

                <button
                    onClick={loadPage}
                    style={{
                        ...buttonStyle,
                        background: '#f3f4f6',
                        color: '#111827'
                    }}
                >
                    Refresh
                </button>
            </div>

            {error && (
                <div style={{
                    padding: 12,
                    background: '#fee2e2',
                    color: '#991b1b',
                    borderRadius: 7,
                    marginBottom: 16
                }}>
                    {error}
                </div>
            )}

            {success && (
                <div style={{
                    padding: 12,
                    background: '#dcfce7',
                    color: '#166534',
                    borderRadius: 7,
                    marginBottom: 16
                }}>
                    {success}
                </div>
            )}

            <section style={{
                background: '#fff',
                border: '1px solid #e5e7eb',
                borderRadius: 10,
                padding: 20,
                marginBottom: 24
            }}>
                <h3>Create Stocktaking Draft</h3>

                <label>Reason for stocktaking</label>
                <input
                    style={{ ...inputStyle, marginTop: 6, marginBottom: 18 }}
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="e.g. Monthly physical stock count"
                />

                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 12,
                    alignItems: 'end'
                }}>
                    <div>
                        <label>Product</label>
                        <select
                            style={{ ...inputStyle, marginTop: 6 }}
                            value={productId}
                            onChange={e => setProductId(e.target.value)}
                        >
                            <option value="">Select product</option>
                            {products.map(product => (
                                <option key={product.id} value={product.id}>
                                    {product.name} {product.sku ? `(${product.sku})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label>Physical quantity counted</label>
                        <input
                            type="number"
                            min="0"
                            step="0.001"
                            style={{ ...inputStyle, marginTop: 6 }}
                            value={countedQuantity}
                            onChange={e => setCountedQuantity(e.target.value)}
                            placeholder="Enter quantity"
                        />
                    </div>

                    <div>
                        <label>Item note (optional)</label>
                        <input
                            style={{ ...inputStyle, marginTop: 6 }}
                            value={itemNote}
                            onChange={e => setItemNote(e.target.value)}
                            placeholder="e.g. Damaged items excluded"
                        />
                    </div>

                    <button
                        onClick={addItem}
                        style={{
                            ...buttonStyle,
                            background: '#1d4ed8',
                            color: '#fff'
                        }}
                    >
                        Add Product
                    </button>
                </div>

                {items.length > 0 && (
                    <div style={{ overflowX: 'auto', marginTop: 20 }}>
                        <h4>Products to count ({items.length})</h4>

                        <table style={{
                            width: '100%',
                            borderCollapse: 'collapse',
                            textAlign: 'left'
                        }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: 10 }}>Product</th>
                                    <th style={{ padding: 10 }}>Counted quantity</th>
                                    <th style={{ padding: 10 }}>Note</th>
                                    <th style={{ padding: 10 }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map(item => (
                                    <tr key={item.productId}>
                                        <td style={{ padding: 10 }}>
                                            {item.productName}
                                        </td>
                                        <td style={{ padding: 10 }}>
                                            {item.countedQuantity}
                                        </td>
                                        <td style={{ padding: 10 }}>
                                            {item.note || '—'}
                                        </td>
                                        <td style={{ padding: 10 }}>
                                            <button
                                                onClick={() => removeItem(item.productId)}
                                                style={{
                                                    ...buttonStyle,
                                                    background: '#fee2e2',
                                                    color: '#991b1b'
                                                }}
                                            >
                                                Remove
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <button
                    onClick={createDraft}
                    disabled={saving}
                    style={{
                        ...buttonStyle,
                        marginTop: 18,
                        background: '#15803d',
                        color: '#fff',
                        opacity: saving ? 0.6 : 1
                    }}
                >
                    {saving ? 'Saving...' : 'Save Stocktaking Draft'}
                </button>
            </section>

            <section style={{
                background: '#fff',
                border: '1px solid #e5e7eb',
                borderRadius: 10,
                padding: 20
            }}>
                <h3>Stocktaking History</h3>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        textAlign: 'left'
                    }}>
                        <thead>
                            <tr style={{ background: '#f9fafb' }}>
                                <th style={{ padding: 12 }}>Adjustment No.</th>
                                <th style={{ padding: 12 }}>Reason</th>
                                <th style={{ padding: 12 }}>Items</th>
                                <th style={{ padding: 12 }}>Status</th>
                                <th style={{ padding: 12 }}>Created</th>
                                <th style={{ padding: 12 }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {adjustments.length === 0 ? (
                                <tr>
                                    <td colSpan="6" style={{
                                        padding: 20,
                                        textAlign: 'center'
                                    }}>
                                        No stocktaking records found.
                                    </td>
                                </tr>
                            ) : adjustments.map(adjustment => (
                                <tr key={adjustment.id}>
                                    <td style={{ padding: 12 }}>
                                        {adjustment.adjustment_no}
                                    </td>
                                    <td style={{ padding: 12 }}>
                                        {adjustment.reason}
                                    </td>
                                    <td style={{ padding: 12 }}>
                                        {adjustment.item_count}
                                    </td>
                                    <td style={{ padding: 12 }}>
                                        {adjustment.status.toUpperCase()}
                                    </td>
                                    <td style={{ padding: 12 }}>
                                        {new Date(adjustment.created_at).toLocaleDateString()}
                                    </td>
                                    <td style={{
                                        padding: 12,
                                        display: 'flex',
                                        gap: 6,
                                        flexWrap: 'wrap'
                                    }}>
                                        <button
                                            onClick={() => viewDetails(adjustment.id)}
                                            style={{
                                                ...buttonStyle,
                                                background: '#dbeafe',
                                                color: '#1e40af'
                                            }}
                                        >
                                            View
                                        </button>

                                        {adjustment.status === 'draft' && canPostAdjustments && (
                                            <>
                                                <button
                                                    disabled={saving}
                                                    onClick={() => postAdjustment(adjustment.id)}
                                                    style={{
                                                        ...buttonStyle,
                                                        background: '#dcfce7',
                                                        color: '#166534'
                                                    }}
                                                >
                                                    Post
                                                </button>

                                                <button
                                                    disabled={saving}
                                                    onClick={() => cancelAdjustment(adjustment.id)}
                                                    style={{
                                                        ...buttonStyle,
                                                        background: '#fee2e2',
                                                        color: '#991b1b'
                                                    }}
                                                >
                                                    Cancel
                                                </button>
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            {selectedAdjustment && (
                <section style={{
                    background: '#fff',
                    border: '1px solid #d1d5db',
                    borderRadius: 10,
                    padding: 20,
                    marginTop: 24
                }}>
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12
                    }}>
                        <h3>{selectedAdjustment.adjustment_no}</h3>
                        <button
                            onClick={() => {
                                setSelectedAdjustment(null);
                                setDetails([]);
                            }}
                            style={{
                                ...buttonStyle,
                                background: '#f3f4f6'
                            }}
                        >
                            Close
                        </button>
                    </div>

                    <p>Reason: {selectedAdjustment.reason}</p>
                    <p>Status: {selectedAdjustment.status.toUpperCase()}</p>

                    <div style={{ overflowX: 'auto' }}>
                        <table style={{
                            width: '100%',
                            borderCollapse: 'collapse',
                            textAlign: 'left'
                        }}>
                            <thead>
                                <tr>
                                    <th style={{ padding: 10 }}>Product</th>
                                    <th style={{ padding: 10 }}>System stock</th>
                                    <th style={{ padding: 10 }}>Physical count</th>
                                    <th style={{ padding: 10 }}>Difference</th>
                                </tr>
                            </thead>
                            <tbody>
                                {details.map(item => (
                                    <tr key={item.id}>
                                        <td style={{ padding: 10 }}>
                                            {item.product_name}
                                        </td>
                                        <td style={{ padding: 10 }}>
                                            {item.system_quantity}
                                        </td>
                                        <td style={{ padding: 10 }}>
                                            {item.counted_quantity}
                                        </td>
                                        <td style={{
                                            padding: 10,
                                            color: Number(item.difference) < 0
                                                ? '#dc2626'
                                                : Number(item.difference) > 0
                                                    ? '#15803d'
                                                    : '#374151',
                                            fontWeight: 700
                                        }}>
                                            {Number(item.difference) > 0 ? '+' : ''}
                                            {item.difference}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
}
