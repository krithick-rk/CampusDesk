import type { ReactNode } from 'react';

export interface AlertBannerProps {
  variant: 'error' | 'success' | 'warning' | 'info';
  title?: string;
  message: string;
  actions?: ReactNode;
}

export function AlertBanner({ variant, title, message, actions }: AlertBannerProps) {
  const isAlert = variant === 'error' || variant === 'warning';
  return (
    <div
      className={`alert alert-${variant}`}
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
    >
      {title ? <strong>{title}</strong> : null}
      <span>{message}</span>
      {actions ? <div className="inline-wrap">{actions}</div> : null}
    </div>
  );
}
