import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { api } from '../services/api';

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [socket, setSocket] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifications, setRecentNotifications] = useState([]);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications?limit=10');
      setRecentNotifications(res.data.data.notifications || []);
      setUnreadCount(res.data.data.unreadCount || 0);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !user) {
      setUnreadCount(0);
      setRecentNotifications([]);
      return;
    }

    fetchNotifications();

    const sock = io('/', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    sock.on('notification:new', (notif) => {
      setUnreadCount((c) => c + 1);
      setRecentNotifications((prev) => [notif, ...prev].slice(0, 10));
      if (notif.severity === 'CRITICAL') {
        toast.error(notif.message, notif.title);
      } else if (notif.severity === 'WARNING') {
        toast.warning(notif.message, notif.title);
      } else {
        toast.info(notif.message, notif.title);
      }
    });

    setSocket(sock);

    return () => {
      sock.disconnect();
      setSocket(null);
    };
  }, [isAuthenticated, user?._id]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        unreadCount,
        setUnreadCount,
        recentNotifications,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
};
