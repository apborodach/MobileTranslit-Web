import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error' | 'task';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  notificationPermission: NotificationPermission | 'unsupported';
  requestBrowserNotifications: () => Promise<void>;
  sendBrowserNotification: (title: string, body: string) => void;
  unreadTaskAlerts: number;
  incrementUnreadTaskAlerts: () => void;
  clearUnreadTaskAlerts: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const BASE_TITLE = 'MobileTranslit Web';

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [unreadTaskAlerts, setUnreadTaskAlerts] = useState(0);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));

  useEffect(() => {
    document.title = unreadTaskAlerts > 0 ? `(${unreadTaskAlerts}) ${BASE_TITLE}` : BASE_TITLE;
  }, [unreadTaskAlerts]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, toast.variant === 'task' ? 7500 : 4500);
    },
    []
  );

  const requestBrowserNotifications = useCallback(async () => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      pushToast({
        title: 'Уведомления браузера включены',
        description: 'Вы будете получать оповещения ОС при назначении новых задач.',
        variant: 'success',
      });
    }
  }, [pushToast]);

  const sendBrowserNotification = useCallback((title: string, body: string) => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          tag: `mt_task_${Date.now()}`,
        });
      } catch {
        // Ignore if browser blocks Notification constructor
      }
    }
  }, []);

  const incrementUnreadTaskAlerts = useCallback(() => {
    setUnreadTaskAlerts((n) => n + 1);
  }, []);

  const clearUnreadTaskAlerts = useCallback(() => {
    setUnreadTaskAlerts(0);
  }, []);

  return (
    <ToastContext.Provider
      value={{
        pushToast,
        notificationPermission,
        requestBrowserNotifications,
        sendBrowserNotification,
        unreadTaskAlerts,
        incrementUnreadTaskAlerts,
        clearUnreadTaskAlerts,
      }}
    >
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const styles: Record<ToastVariant, string> = {
            info: 'border-skyaccent/40 bg-surface text-slate-100',
            success: 'border-emeraldaccent/50 bg-surface text-emerald-100',
            warning: 'border-amberaccent/50 bg-surface text-amber-100',
            error: 'border-coralaccent/50 bg-surface text-rose-100',
            task: 'border-skyaccent bg-skycontainer/95 text-sky-50 shadow-skyaccent/20',
          };
          const Icon =
            t.variant === 'success'
              ? CheckCircle2
              : t.variant === 'warning' || t.variant === 'error'
                ? AlertTriangle
                : t.variant === 'task'
                  ? Bell
                  : Info;

          return (
            <div
              key={t.id}
              className={`animate-toast-in pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-all duration-200 ${styles[t.variant]}`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 opacity-90" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">{t.description}</p>
                )}
                {t.actionLabel && t.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onAction?.();
                      dismiss(t.id);
                    }}
                    className="mt-2 rounded-md bg-skyaccent/20 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-skyaccent/30"
                  >
                    {t.actionLabel}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Закрыть уведомление"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
