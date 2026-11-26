import { useEffect, useState } from 'react';
import {
  Save,
  Store,
  CreditCard,
  Receipt,
  Package,
  Globe,
} from 'lucide-react';
import toast from 'react-hot-toast';
import systemSettingsService from '../services/systemSettingsService';

const initialSettings = {
  boutique_name: 'BoutiquePro',
  boutique_phone: '',
  boutique_email: '',
  boutique_address: '',
  currency: 'GHS',
  tax_enabled: false,
  tax_rate: 0,
  receipt_header: '',
  receipt_footer: 'Thank you for shopping with us!',
  receipt_paper_size: '80mm',
  low_stock_threshold: 5,
  business_timezone: 'Africa/Accra',
};

export default function SystemSettings() {
  const [settings, setSettings] = useState(initialSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let mounted = true;

    const fetchSettings = async () => {
      try {
        const response = await systemSettingsService.getSettings();
        if (mounted) {
          setSettings({
            ...initialSettings,
            ...(response.settings || {}),
          });
        }
      } catch (error) {
        if (mounted) {
          toast.error(
            error.response?.data?.message || 'Failed to load system settings.'
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void fetchSettings();

    return () => {
      mounted = false;
    };
  }, []);

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setSettings((previous) => ({
      ...previous,
      [name]:
        type === 'checkbox'
          ? checked
          : type === 'number'
            ? Number(value)
            : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      await systemSettingsService.updateSettings(settings);
      toast.success('System settings saved successfully.');
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Failed to save system settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'settings-input';
  const sectionClass = 'settings-card';

  if (loading) {
    return (
      <div className="settings-loading">
        Loading system settings...
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div className="settings-page-header">
        <div>
          <h1 className="settings-page-title">
            System Settings
          </h1>
          <p className="settings-page-description">
            Configure your boutique's business and system preferences.
          </p>
        </div>

        <button
          type="submit"
          form="system-settings-form"
          disabled={saving}
          className="settings-save-button"
        >
          <Save size={17} />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <form
        id="system-settings-form"
        onSubmit={handleSubmit}
        className="settings-form"
      >
        {/* BUSINESS INFORMATION */}
        <section className={sectionClass}>
          <div className="settings-section-heading">
            <Store className="settings-section-icon" />
            <div>
              <h2 className="settings-section-title">
                Business Information
              </h2>
              <p className="settings-section-description">
                Your boutique's contact and business details.
              </p>
            </div>
          </div>

          <div className="settings-fields-grid">
            <Field label="Boutique Name">
              <input
                className={inputClass}
                name="boutique_name"
                value={settings.boutique_name}
                onChange={handleChange}
                required
                maxLength={150}
              />
            </Field>

            <Field label="Phone Number">
              <input
                className={inputClass}
                name="boutique_phone"
                value={settings.boutique_phone}
                onChange={handleChange}
                maxLength={30}
              />
            </Field>

            <Field label="Email Address">
              <input
                type="email"
                className={inputClass}
                name="boutique_email"
                value={settings.boutique_email}
                onChange={handleChange}
                maxLength={255}
              />
            </Field>

            <Field label="Business Address">
              <input
                className={inputClass}
                name="boutique_address"
                value={settings.boutique_address}
                onChange={handleChange}
                maxLength={500}
              />
            </Field>
          </div>
        </section>

        {/* FINANCIAL SETTINGS */}
        <section className={sectionClass}>
          <div className="settings-section-heading">
            <CreditCard className="settings-section-icon" />
            <div>
              <h2 className="settings-section-title">
                Financial Settings
              </h2>
              <p className="settings-section-description">
                Configure currency and tax preferences.
              </p>
            </div>
          </div>

          <div className="settings-fields-grid">
            <Field label="Currency">
              <select
                className={inputClass}
                name="currency"
                value={settings.currency}
                onChange={handleChange}
              >
                <option value="GHS">GHS - Ghana Cedi</option>
              </select>
            </Field>

            <Field label="Tax Rate (%)">
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className={inputClass}
                name="tax_rate"
                value={settings.tax_rate}
                onChange={handleChange}
                disabled={!settings.tax_enabled}
              />
            </Field>
          </div>

          <label className="settings-checkbox">
            <input
              type="checkbox"
              name="tax_enabled"
              checked={settings.tax_enabled}
              onChange={handleChange}
              className="h-4 w-4"
            />
            <span>
              Enable tax calculations
            </span>
          </label>
        </section>

        {/* RECEIPT SETTINGS */}
        <section className={sectionClass}>
          <div className="settings-section-heading">
            <Receipt className="settings-section-icon" />
            <div>
              <h2 className="settings-section-title">
                Receipt Settings
              </h2>
              <p className="settings-section-description">
                Customize the information printed on sales receipts.
              </p>
            </div>
          </div>

          <div className="settings-fields-stack">
            <Field label="Receipt Header">
              <textarea
                className={inputClass}
                name="receipt_header"
                value={settings.receipt_header}
                onChange={handleChange}
                rows={2}
                maxLength={500}
              />
            </Field>

            <Field label="Receipt Footer">
              <textarea
                className={inputClass}
                name="receipt_footer"
                value={settings.receipt_footer}
                onChange={handleChange}
                rows={2}
                maxLength={500}
              />
            </Field>

            <Field label="Receipt Paper Size">
              <select
                className={inputClass}
                name="receipt_paper_size"
                value={settings.receipt_paper_size}
                onChange={handleChange}
              >
                <option value="58mm">58mm Thermal Receipt</option>
                <option value="80mm">80mm Thermal Receipt</option>
              </select>
            </Field>
          </div>
        </section>

        {/* INVENTORY SETTINGS */}
        <section className={sectionClass}>
          <div className="settings-section-heading">
            <Package className="settings-section-icon" />
            <div>
              <h2 className="settings-section-title">
                Inventory Settings
              </h2>
              <p className="settings-section-description">
                Configure when low-stock alerts should be triggered.
              </p>
            </div>
          </div>

          <Field label="Low Stock Alert Threshold">
            <input
              type="number"
              min="0"
              className={inputClass}
              name="low_stock_threshold"
              value={settings.low_stock_threshold}
              onChange={handleChange}
            />
          </Field>

          <p className="settings-help-text">
            Products with stock at or below this quantity should be flagged
            as low stock.
          </p>
        </section>

        {/* REGIONAL SETTINGS */}
        <section className={sectionClass}>
          <div className="settings-section-heading">
            <Globe className="settings-section-icon" />
            <div>
              <h2 className="settings-section-title">
                Regional Settings
              </h2>
              <p className="settings-section-description">
                Configure the business time zone.
              </p>
            </div>
          </div>

          <Field label="Business Time Zone">
            <select
              className={inputClass}
              name="business_timezone"
              value={settings.business_timezone}
              onChange={handleChange}
            >
              <option value="Africa/Accra">
                Africa/Accra (Ghana)
              </option>
            </select>
          </Field>
        </section>

        <div className="settings-actions">
          <button
            type="submit"
            disabled={saving}
            className="settings-save-button"
          >
            <Save size={17} />
            {saving ? 'Saving...' : 'Save All Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="settings-field">
      <label>
        {label}
      </label>
      {children}
    </div>
  );
}