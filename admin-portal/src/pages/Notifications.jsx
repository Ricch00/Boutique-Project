import { useEffect, useState } from 'react';
import notificationsService from '../services/notificationsService';

const notificationIcons = {
    info: 'ℹ️',
    success: '✅',
    warning: '⚠️',
    error: '❌',
    low_stock: '📦',
    payment: '💳'
};

export default function Notifications() {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('all');

    const loadNotifications = async () => {
        try {
            setError('');

            const response = await notificationsService.getAll();

            setNotifications(
                Array.isArray(response.notifications)
                    ? response.notifications
                    : []
            );
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Unable to load notifications.'
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let mounted = true;

        const fetchInitialNotifications = async () => {
            try {
                const response = await notificationsService.getAll();
                if (mounted) {
                    setNotifications(
                        Array.isArray(response.notifications)
                            ? response.notifications
                            : []
                    );
                }
            } catch (err) {
                if (mounted) {
                    setError(
                        err.response?.data?.message ||
                        'Unable to load notifications.'
                    );
                }
            } finally {
                if (mounted) {
                    setLoading(false);
                }
            }
        };

        void fetchInitialNotifications();

        return () => {
            mounted = false;
        };
    }, []);

    const unreadCount = notifications.filter(
        notification => !notification.is_read
    ).length;

    const visibleNotifications = notifications.filter(notification => {
        if (filter === 'unread') return !notification.is_read;
        if (filter === 'read') return notification.is_read;
        return true;
    });

    const handleMarkRead = async (id) => {
        try {
            await notificationsService.markAsRead(id);
            await loadNotifications();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to update notification.');
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await notificationsService.markAllAsRead();
            await loadNotifications();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to update notifications.');
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this notification?')) return;

        try {
            await notificationsService.delete(id);
            await loadNotifications();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to delete notification.');
        }
    };

    const formatDate = (date) => {
        return new Date(date).toLocaleString('en-GH', {
            dateStyle: 'medium',
            timeStyle: 'short'
        });
    };

    return (
        <div style={styles.page}>
            <div style={styles.header}>
                <div>
                    <h1 style={styles.heading}>Notifications</h1>
                    <p style={styles.subtitle}>
                        Stay updated on important BoutiquePro activities.
                    </p>
                </div>

                <div style={styles.unreadBadge}>
                    {unreadCount} Unread
                </div>
            </div>

            {error && <div style={styles.error}>{error}</div>}

            <section style={styles.card}>
                <div style={styles.toolbar}>
                    <div style={styles.filters}>
                        {['all', 'unread', 'read'].map(item => (
                            <button
                                key={item}
                                onClick={() => setFilter(item)}
                                style={{
                                    ...styles.filterButton,
                                    ...(filter === item ? styles.activeFilter : {})
                                }}
                            >
                                {item.charAt(0).toUpperCase() + item.slice(1)}
                            </button>
                        ))}
                    </div>

                    <button
                        onClick={handleMarkAllRead}
                        disabled={unreadCount === 0}
                        style={styles.markAllButton}
                    >
                        Mark all as read
                    </button>
                </div>

                {loading ? (
                    <p>Loading notifications...</p>
                ) : visibleNotifications.length === 0 ? (
                    <div style={styles.empty}>
                        <div style={{ fontSize: 38 }}>🔔</div>
                        <h3>No notifications</h3>
                        <p>There are no notifications in this section.</p>
                    </div>
                ) : (
                    <div>
                        {visibleNotifications.map(notification => (
                            <div
                                key={notification.id}
                                style={{
                                    ...styles.notification,
                                    background: notification.is_read ? '#fff' : '#eff6ff'
                                }}
                            >
                                <div style={styles.icon}>
                                    {notificationIcons[notification.type] || '🔔'}
                                </div>

                                <div style={styles.content}>
                                    <div style={styles.titleRow}>
                                        <strong>{notification.title}</strong>

                                        {!notification.is_read && (
                                            <span style={styles.newBadge}>NEW</span>
                                        )}
                                    </div>

                                    <p style={styles.message}>
                                        {notification.message}
                                    </p>

                                    <span style={styles.date}>
                                        {formatDate(notification.created_at)}
                                    </span>
                                </div>

                                <div style={styles.actions}>
                                    {!notification.is_read && (
                                        <button
                                            onClick={() => handleMarkRead(notification.id)}
                                            style={styles.actionButton}
                                        >
                                            Mark read
                                        </button>
                                    )}

                                    <button
                                        onClick={() => handleDelete(notification.id)}
                                        style={styles.deleteButton}
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}

const styles = {
    page: { padding: 24, color: '#1f2937' },
    header: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
        flexWrap: 'wrap',
        marginBottom: 24
    },
    heading: { margin: 0, fontSize: 26 },
    subtitle: { color: '#6b7280', marginTop: 7 },
    unreadBadge: {
        background: '#dbeafe',
        color: '#1d4ed8',
        padding: '10px 16px',
        borderRadius: 20,
        fontWeight: 600
    },
    card: {
        background: '#fff',
        padding: 22,
        borderRadius: 12,
        boxShadow: '0 1px 4px #00000012'
    },
    toolbar: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
        marginBottom: 18
    },
    filters: { display: 'flex', gap: 8 },
    filterButton: {
        padding: '9px 15px',
        border: '1px solid #e5e7eb',
        background: '#fff',
        borderRadius: 7,
        cursor: 'pointer'
    },
    activeFilter: {
        background: '#2563eb',
        color: '#fff',
        borderColor: '#2563eb'
    },
    markAllButton: {
        padding: '9px 14px',
        background: '#f3f4f6',
        border: '1px solid #e5e7eb',
        borderRadius: 7,
        cursor: 'pointer'
    },
    notification: {
        display: 'flex',
        alignItems: 'flex-start',
        gap: 14,
        padding: 17,
        borderTop: '1px solid #e5e7eb',
        borderRadius: 8,
        flexWrap: 'wrap'
    },
    icon: { fontSize: 25 },
    content: { flex: 1, minWidth: 180 },
    titleRow: {
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        flexWrap: 'wrap'
    },
    newBadge: {
        fontSize: 10,
        background: '#dbeafe',
        color: '#1d4ed8',
        padding: '3px 7px',
        borderRadius: 10,
        fontWeight: 700
    },
    message: { margin: '7px 0', color: '#4b5563' },
    date: { fontSize: 12, color: '#9ca3af' },
    actions: { display: 'flex', gap: 7, flexWrap: 'wrap' },
    actionButton: {
        border: '1px solid #d1d5db',
        background: '#fff',
        padding: '7px 10px',
        borderRadius: 6,
        cursor: 'pointer'
    },
    deleteButton: {
        border: '1px solid #fecaca',
        color: '#dc2626',
        background: '#fff',
        padding: '7px 10px',
        borderRadius: 6,
        cursor: 'pointer'
    },
    empty: {
        textAlign: 'center',
        padding: 45,
        color: '#6b7280'
    },
    error: {
        background: '#fee2e2',
        color: '#991b1b',
        padding: 12,
        borderRadius: 8,
        marginBottom: 16
    }
};