import type React from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

type NotificationContextType = { addNotification: (message: string) => void };
const NotificationContext = createContext<NotificationContextType | undefined>(undefined);
type Notification = { id: number; message: string; remainingTime: number; paused: boolean };

const DURATION = 5000;
const TICK = 100;

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<Notification[]>([]);
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const remove = useCallback((id: number) => {
    setItems((prev) => prev.filter((n) => n.id !== id));
    if (timers.current[id]) { clearTimeout(timers.current[id]); delete timers.current[id]; }
  }, []);

  const addNotification = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, remainingTime: DURATION, paused: false }]);
    timers.current[id] = setTimeout(() => remove(id), DURATION);
  }, [remove]);

  const onEnter = (id: number) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, paused: true } : n)));
    clearTimeout(timers.current[id]);
  };

  const onLeave = (id: number) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, paused: false } : n)));
    const found = items.find((n) => n.id === id);
    if (found) timers.current[id] = setTimeout(() => remove(id), found.remainingTime);
  };

  const hasActive = items.some((n) => !n.paused && n.remainingTime > 0);
  useEffect(() => {
    if (!hasActive) return;
    const interval = setInterval(() => {
      setItems((prev) => prev.map((n) => (n.paused ? n : { ...n, remainingTime: Math.max(0, n.remainingTime - TICK) })));
    }, TICK);
    return () => clearInterval(interval);
  }, [hasActive]);

  const value = useMemo(() => ({ addNotification }), [addNotification]);
  return (
    <NotificationContext.Provider value={value}>
      {children}
      <div style={{ position: 'fixed', top: 20, right: 20, display: 'flex', flexDirection: 'column', gap: 10, zIndex: 1000 }}>
        {items.map((n) => (
          <div key={n.id} onMouseEnter={() => onEnter(n.id)} onMouseLeave={() => onLeave(n.id)} style={{ position: 'relative', backgroundColor: 'var(--cb-bg)', color: 'var(--cb-text)', border: '1px solid var(--cb-border)', padding: '10px 15px', borderRadius: 4, boxShadow: '0 4px 6px rgba(0,0,0,0.35)', overflow: 'hidden' }}>
            {n.message}
            <div style={{ position: 'absolute', bottom: 0, left: 0, height: 4, width: `${(n.remainingTime / DURATION) * 100}%`, backgroundColor: 'var(--cb-accent)', transition: 'width 0.1s linear' }} />
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotification must be used within a NotificationProvider');
  return ctx;
};
