import { useState } from 'react';
import { Check, Palette } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const themes = [
  {
    id: 'emerald',
    name: 'Emerald',
    description: 'The original botanical green palette.',
    accent: '#16865d',
    sidebar: '#142c25',
    canvas: '#f4f7f5'
  },
  {
    id: 'ocean',
    name: 'Ocean',
    description: 'A crisp navy and blue workspace.',
    accent: '#2878c7',
    sidebar: '#17283f',
    canvas: '#f2f6fb'
  },
  {
    id: 'orchid',
    name: 'Orchid',
    description: 'A polished violet with soft lilac surfaces.',
    accent: '#8051b7',
    sidebar: '#2b2039',
    canvas: '#f7f4fa'
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    description: 'Warm clay tones with a muted rose canvas.',
    accent: '#bd5d3d',
    sidebar: '#38251f',
    canvas: '#faf4f1'
  }
];

const layouts = [
  {
    id: 'classic',
    name: 'Modern sidebar',
    description: 'Clear, grouped navigation with a comfortable workspace.'
  },
  {
    id: 'compact',
    name: 'Compact rail',
    description: 'A narrow icon rail keeps more room for your work.'
  },
  {
    id: 'wide',
    name: 'Wide sidebar',
    description: 'A wider navigation panel with room to breathe.'
  },
  {
    id: 'topnav',
    name: 'Top navigation',
    description: 'Browse sections from a horizontal navigation bar.'
  }
];

export default function Appearance() {
  const { user, updateTheme, updateLayout } = useAuth();
  const [saving, setSaving] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);

  async function selectTheme(theme) {
    if (theme === user?.theme || saving) return;

    setSaving(true);
    try {
      await updateTheme(theme);
      toast.success('Your theme has been saved to your account.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save your theme.');
    } finally {
      setSaving(false);
    }
  }

  async function selectLayout(layout) {
    if (layout === user?.layout || savingLayout) return;

    setSavingLayout(true);
    try {
      await updateLayout(layout);
      toast.success('Your workspace layout has been saved to your account.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save your layout.');
    } finally {
      setSavingLayout(false);
    }
  }

  return (
    <section className="appearance-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h1>Appearance</h1>
          <p>Choose the colors you want to use in BoutiquePro.</p>
        </div>
      </header>

      <section className="appearance-panel" aria-labelledby="appearance-themes-title">
        <div className="appearance-panel-heading">
          <span className="appearance-heading-icon"><Palette size={19} /></span>
          <div>
            <h2 id="appearance-themes-title">Workspace theme</h2>
            <p>Your choice is saved to your account and follows you across devices.</p>
          </div>
        </div>

        <div className="appearance-theme-grid">
          {themes.map((theme) => {
            const selected = user?.theme === theme.id;
            return (
              <button
                type="button"
                key={theme.id}
                className={`appearance-theme-card${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                disabled={saving}
                onClick={() => selectTheme(theme.id)}
              >
                <span
                  className="appearance-theme-preview"
                  style={{
                    '--preview-sidebar': theme.sidebar,
                    '--preview-accent': theme.accent,
                    '--preview-canvas': theme.canvas
                  }}
                  aria-hidden="true"
                >
                  <span className="appearance-preview-sidebar" />
                  <span className="appearance-preview-content">
                    <span />
                    <span />
                    <span />
                  </span>
                </span>
                <span className="appearance-theme-details">
                  <span>
                    <strong>{theme.name}</strong>
                    <small>{theme.description}</small>
                  </span>
                  {selected && <Check size={19} aria-label="Selected" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="appearance-account-note">
          Each staff account can choose its own theme. Other users’ preferences are not changed.
        </p>
      </section>

      <section className="appearance-panel" aria-labelledby="appearance-layouts-title">
        <div className="appearance-panel-heading">
          <span className="appearance-heading-icon"><Palette size={19} /></span>
          <div>
            <h2 id="appearance-layouts-title">Workspace layout</h2>
            <p>Choose how navigation is arranged in your workspace.</p>
          </div>
        </div>

        <div className="appearance-layout-grid">
          {layouts.map((layout) => {
            const selected = (user?.layout || 'classic') === layout.id;
            return (
              <button
                type="button"
                key={layout.id}
                className={`appearance-layout-card${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                disabled={savingLayout}
                onClick={() => selectLayout(layout.id)}
              >
                <span
                  className={`appearance-layout-preview layout-preview-${layout.id}`}
                  aria-hidden="true"
                >
                  <span className="layout-preview-navigation" />
                  <span className="layout-preview-workspace">
                    <i />
                    <i />
                  </span>
                </span>
                <span className="appearance-layout-details">
                  <span>
                    <strong>{layout.name}</strong>
                    <small>{layout.description}</small>
                  </span>
                  {selected && <Check size={19} aria-label="Selected" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="appearance-account-note">
          Layout choices are saved per account and follow you across devices.
        </p>
      </section>
    </section>
  );
}
