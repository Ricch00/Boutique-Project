import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import notificationsService from '../services/notificationsService';

export default function NotificationBadge() {
    const [count, setCount] = useState(0);
    const navigate = useNavigate();

    useEffect(() => {
        let mounted = true;

        const loadCount = async () => {
            try {
                const response = await notificationsService.getUnreadCount();

                if (mounted) {
                    setCount(Number(response.unread_count || 0));
                }
            } catch (error) {
                console.error('Unable to load notification count:', error);
            }
        };

        loadCount();

        const interval = setInterval(loadCount, 30000);

        return () => {
            mounted = false;
            clearInterval(interval);
        };
    }, []);

    return (
        <button
            type="button"
            onClick={() => navigate('/notifications')}
            title="Notifications"
            aria-label={`Notifications, ${count} unread`}
            style={styles.button}
        >
            <Bell size={21} />

            {count > 0 && (
                <span style={styles.badge}>
                    {count > 99 ? '99+' : count}
                </span>
            )}
        </button>
    );
}

const styles = {
    button: {
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 40,
        border: 'none',
        borderRadius: 8,
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer'
    },
    badge: {
        position: 'absolute',
        top: 0,
        right: 0,
        minWidth: 17,
        height: 17,
        padding: '0 4px',
        borderRadius: 20,
        background: '#dc2626',
        color: '#fff',
        fontSize: 10,
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    }
};