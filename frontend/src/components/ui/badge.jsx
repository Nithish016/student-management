import * as React from 'react';
import { cn } from '@/lib/utils';
import { STATUS_BADGE_MAP } from '@/utils/formatters';

export function Badge({ className, variant = 'default', status, children, ...props }) {
  const statusClass = status ? STATUS_BADGE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200' : '';
  const variantMap = {
    default: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    secondary: 'bg-slate-100 text-slate-700 border-slate-200',
    outline: 'bg-white text-slate-700 border-slate-200',
    destructive: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
        status ? statusClass : variantMap[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
