
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Printer, ArrowLeft, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import receiptsService from '../services/receiptsService';

export default function Receipt() {
  const { saleId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const autoPrint = searchParams.get('autoprint') === '1';
  const autoPrintedSaleId = useRef(null);

  const [receiptState, setReceiptState] = useState({
    saleId: null,
    receipt: null,
    loading: true,
  });
  const { receipt, loading } = receiptState.saleId === saleId
    ? receiptState
    : { receipt: null, loading: true };

  useEffect(() => {
    let active = true;

    const fetchReceipt = async () => {
      try {
        const response = await receiptsService.getReceipt(saleId);
        if (active) {
          setReceiptState({ saleId, receipt: response.receipt, loading: false });
        }
      } catch (error) {
        if (active) {
          toast.error(
            error.response?.data?.message || 'Unable to load receipt.'
          );
          setReceiptState({ saleId, receipt: null, loading: false });
        }
      }
    };

    void fetchReceipt();
    return () => {
      active = false;
    };
  }, [saleId]);

  useEffect(() => {
    if (
      !autoPrint ||
      !receipt ||
      receipt.sale.id === autoPrintedSaleId.current
    ) {
      return undefined;
    }

    autoPrintedSaleId.current = receipt.sale.id;
    const timer = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(timer);
  }, [autoPrint, receipt]);

  const money = (value) =>
    Number(value || 0).toLocaleString('en-GH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const formatDate = (value, timezone) =>
    new Date(value).toLocaleString('en-GH', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone || 'Africa/Accra',
    });

  if (loading) {
    return (
      <div className="receipt-loading">
        <Loader2 className="animate-spin" />
        Loading receipt...
      </div>
    );
  }

  if (!receipt) {
    return (
      <div className="receipt-not-found">
        <p>Receipt not found.</p>
        <button
          onClick={() => navigate(-1)}
          className="receipt-back-link"
        >
          Go Back
        </button>
      </div>
    );
  }

  const { business, sale, items, payments } = receipt;
  const totalPaid = payments
    .filter((payment) => payment.status === 'paid')
    .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
  const cashReceived = Number(sale.cashReceived ?? sale.total);
  const change = Math.max(0, cashReceived - Number(sale.total));
  const paperSize = business.paperSize === '58mm' ? '58mm' : '80mm';

  return (
    <div className="receipt-page">
      <div className="receipt-toolbar no-print">
        <button
          onClick={() => navigate(-1)}
          className="receipt-button receipt-back-button"
        >
          <ArrowLeft size={16} />
          Back
        </button>

        <button
          onClick={() => window.print()}
          className="receipt-button receipt-print-button"
        >
          <Printer size={17} />
          Print Receipt
        </button>
      </div>

      <div className={`receipt-paper receipt-paper--${paperSize}`}>
        <div className="receipt-header">
          <h2>{business.name}</h2>

          {business.address && <p>{business.address}</p>}
          {business.phone && <p>Tel: {business.phone}</p>}
          {business.email && <p>{business.email}</p>}

          {business.header && (
            <p className="receipt-extra-header">
              {business.header}
            </p>
          )}
        </div>

        <div className="receipt-meta">
          <div><span>Receipt</span><strong>{sale.receiptNo}</strong></div>
          <div><span>Date</span><strong>{formatDate(sale.date, business.timezone)}</strong></div>
          <div><span>Cashier</span><strong>{sale.cashier}</strong></div>
          <div><span>Customer</span><strong>{sale.customer}</strong></div>
          {sale.customerPhone && (
            <div><span>Customer Tel</span><strong>{sale.customerPhone}</strong></div>
          )}
        </div>

        <div className="receipt-items-heading">
          <span>ITEM</span>
          <span>TOTAL</span>
        </div>

        <div className="receipt-items">
          {items.map((item, index) => (
            <div className="receipt-item" key={`${item.sku}-${index}`}>
              <strong>{item.product_name}</strong>
              <div className="receipt-item-details">
                <span>
                  {item.quantity} x {money(item.unit_price)}
                </span>
                <span>{money(item.line_total)}</span>
              </div>
              {item.sku && (
                <small>SKU: {item.sku}</small>
              )}
            </div>
          ))}
        </div>

        <div className="receipt-totals">
          <div>
            <span>Subtotal</span>
            <span>{sale.currency} {money(sale.subtotal)}</span>
          </div>

          <div>
            <span>Discount</span>
            <span>-{sale.currency} {money(sale.discount)}</span>
          </div>

          <div>
            <span>Tax</span>
            <span>{sale.currency} {money(sale.tax)}</span>
          </div>

          <div className="receipt-grand-total">
            <span>TOTAL</span>
            <span>{sale.currency} {money(sale.total)}</span>
          </div>
        </div>

        <div className="receipt-payments">
          <h4>PAYMENT DETAILS</h4>

          {payments.map((payment, index) => (
            <div key={index} className="receipt-payment">
              <div>
                <span>{payment.payment_method}</span>
                <span>
                  {sale.currency} {money(payment.amount)}
                </span>
              </div>
              <p>Status: {payment.status}</p>
              {payment.provider_reference && (
                <p>Reference: {payment.provider_reference}</p>
              )}
            </div>
          ))}

          <div className="receipt-payment-summary">
            <div><span>Total paid</span><strong>{sale.currency} {money(totalPaid)}</strong></div>
            <div><span>Cash received</span><strong>{sale.currency} {money(cashReceived)}</strong></div>
            <div><span>Change</span><strong>{sale.currency} {money(change)}</strong></div>
          </div>
        </div>

        <div className="receipt-footer">
          {business.footer && <p>{business.footer}</p>}
          <p>PLEASE COME AGAIN!</p>
          <span>Powered by BoutiquePro</span>
        </div>
      </div>
    </div>
  );
}
