
import {
  LayoutDashboard,
  Package,
  Boxes,
  History,
  ShoppingCart,
  Users,
  Truck,
  ChartNoAxesCombined,
  Settings,
  Store,
  Tags,
  ReceiptText,
  Receipt,
  LogOut,
  X,
  ShoppingBag,
  Palette
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { canAccessRoute } from '../../roleAccess';
import { NavLink } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RotateCcw } from 'lucide-react';
import { ClipboardList } from 'lucide-react';
import { ShieldCheck, ScrollText, KeyRound } from 'lucide-react';

const menuGroups = [
  {
    title: 'MAIN MENU',
    items: [
      {
  label: 'Returns & Refunds',
  path: '/returns',
  icon: RotateCcw
},
{
        label: 'Stocktaking',
        path: '/inventory-adjustments',
        icon: ClipboardList
      },
            { label: 'Staff Management', icon: Users, path: '/staff' },
      { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
      { label: 'Inventory', icon: Boxes, path: '/inventory' },
      { label: 'Products', icon: Package, path: '/products' },
      { label: 'Categories', icon: Tags, path: '/categories' },
      { label: 'Sales & POS', icon: ShoppingCart, path: '/sales' },
      { label: 'Sales History', icon: ReceiptText, path: '/sales/history' },
      { label: 'Expenses', icon: Receipt, path: '/expenses' }
      
      
    ]
  },
  {
    title: 'MANAGEMENT',
    items: [
      { label: 'Stock Movements', icon: History, path: '/movements' },
      { label: 'Purchases', icon: ShoppingBag, path: '/purchases' },
      { label: 'Customers', icon: Users, path: '/customers' },
      { label: 'Suppliers', icon: Truck, path: '/suppliers' }
    ]
  },
  {
    title: 'ANALYTICS',
    items: [
      { label: 'Reports', icon: ChartNoAxesCombined, path: '/reports' },
      { label: 'Settings', icon: Settings, path: '/settings' },
      { label: 'Audit Logs', icon: ScrollText, path: '/audit-logs' },
      { label: 'Access Control', icon: ShieldCheck, path: '/access-control' }
    ]
  },
  {
    title: 'ACCOUNT',
    items: [
      { label: 'Appearance', icon: Palette, path: '/appearance' },
      { label: 'Security', icon: KeyRound, path: '/security' }
    ]
  }
];

export default function Sidebar({ open, onClose }) {
  const { user, logout } = useAuth();
  const roleLabel = user?.role || 'Unassigned';

  async function handleLogout() {
    try {
      await logout();
      onClose?.();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to sign out. Please try again.');
    }
  }

  return (
    <>
      {open && (
        <div className="sidebar-overlay" onClick={onClose} />
      )}

      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-icon">
            <Store size={23} />
          </div>
          <div>
            <h2>BoutiquePro</h2>
            <span>RETAIL MANAGEMENT</span>
          </div>
          <button className="mobile-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-content">
          {menuGroups.map((group) => {
            const visibleItems = group.items.filter((item) =>
              canAccessRoute(user?.role, item.path, user?.permissions)
            );

            if (!visibleItems.length) return null;

            return (
              <div className="menu-group" key={group.title}>
                <p className="menu-heading">{group.title}</p>

                {visibleItems.map((item) => {
                const Icon = item.icon;

                return (
                  <NavLink
                    to={item.path}
                    key={item.path}
                    end={item.path === '/'}
                    title={item.label}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      `menu-link ${isActive ? 'active' : ''}`
                    }
                    onClick={onClose}
                  >
                    <Icon size={19} />
                    <span>{item.label}</span>
                  </NavLink>
                );
                })}
              </div>
            );
          })}
        </div>

        <div className="sidebar-footer">
          <div className="user-avatar">
            {(user?.fullName || user?.full_name)?.slice(0, 2).toUpperCase() || 'AD'}
          </div>

          <div className="user-details">
            <strong>{user?.fullName || user?.full_name || 'Administrator'}</strong>
            <span
              className="staff-role-badge sidebar-role-badge"
              aria-label={`Role: ${roleLabel}`}
            >
              {roleLabel}
            </span>
          </div>

          <button
            type="button"
            className="logout-button"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
    </>
  );
}
