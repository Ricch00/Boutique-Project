
import { Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import NotificationBadge from '../NotificationBadge';

const pageTitles = {
  '/': 'Dashboard',
  '/categories': 'Categories',
  '/customers': 'Customers',
  '/expenses': 'Expenses',
  '/inventory': 'Inventory',
  '/inventory-adjustments': 'Stocktaking',
  '/inventory/operations': 'Inventory Operations',
  '/low-stock': 'Low Stock',
  '/movements': 'Stock Movements',
  '/notifications': 'Notifications',
  '/products': 'Products',
  '/purchases': 'Purchases',
  '/receipts': 'Receipt',
  '/reports': 'Reports',
  '/returns': 'Returns & Refunds',
  '/sales': 'Sales & POS',
  '/sales/history': 'Sales History',
  '/settings': 'Settings',
  '/appearance': 'Appearance',
  '/staff': 'Staff Management',
  '/suppliers': 'Suppliers',
};

export default function Topbar({ onMenuClick }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const currentPage = (pathname.startsWith('/receipts/')
    ? 'Receipt'
    : pageTitles[pathname])
    || pathname.split('/').filter(Boolean).pop()?.replaceAll('-', ' ')
    || 'Dashboard';
  const fullName = user?.fullName || user?.full_name || 'Administrator';
  const roleLabel = user?.role || 'Unassigned';
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="menu-toggle" onClick={onMenuClick} aria-label="Open menu">
          <Menu size={22} />
        </button>

        <div className="breadcrumb">
          <span>Workspace</span>
          <span>/</span>
          <strong>{currentPage}</strong>
        </div>
      </div>

      <div className="topbar-right">
        <NotificationBadge />

        <div className="topbar-divider" />

        <div className="profile-button">
          <div className="user-avatar">{initials}</div>
          <div className="profile-info">
            <strong>{fullName}</strong>
            <span>{user?.email || 'BoutiquePro user'}</span>
          </div>
          <span
            className="staff-role-badge topbar-role-badge"
            aria-label={`Role: ${roleLabel}`}
          >
            {roleLabel}
          </span>
        </div>
      </div>
    </header>
  );
}
