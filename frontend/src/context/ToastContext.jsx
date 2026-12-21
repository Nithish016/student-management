import React, { createContext, useContext } from 'react';
import hotToast from 'react-hot-toast';

const ToastContext = createContext(null);

const formatMessage = (title, description) =>
  description ? `${title}: ${description}` : title;

export function ToastProvider({ children }) {
  const toast = {
    success: (title, description) => hotToast.success(formatMessage(title, description)),
    error: (title, description) => hotToast.error(formatMessage(title, description)),
    warning: (title, description) =>
      hotToast(formatMessage(title, description), { icon: '⚠️' }),
    info: (title, description) =>
      hotToast(formatMessage(title, description), { icon: 'ℹ️' }),
  };

  return <ToastContext.Provider value={{ toast }}>{children}</ToastContext.Provider>;
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};
