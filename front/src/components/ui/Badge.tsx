import React from 'react';
import { cn } from '@/utils/cn';
import type { OfferStatus, OrderStatus, VerificationStatus } from '@/types';

export type BadgeVariant =
  | 'default'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-slate-100 text-slate-700 border-slate-200',
  primary: 'bg-primary-50 text-primary-700 border-primary-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

const dotClasses: Record<BadgeVariant, string> = {
  default: 'bg-slate-500',
  primary: 'bg-primary-600',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  neutral: 'bg-slate-400',
};

export function Badge({
  className,
  variant = 'default',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', dotClasses[variant])} />}
      {children}
    </span>
  );
}

const orderStatusMeta: Record<OrderStatus, { label: string; variant: BadgeVariant }> = {
  OPEN: { label: 'Ochiq', variant: 'primary' },
  MATCHED: { label: 'Usta tanlangan', variant: 'warning' },
  COMPLETED: { label: 'Yakunlangan', variant: 'success' },
  EXPIRED: { label: 'Muddati tugagan', variant: 'neutral' },
  CANCELLED: { label: 'Bekor qilingan', variant: 'danger' },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = orderStatusMeta[status];
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}

const offerStatusMeta: Record<OfferStatus, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Kutilmoqda', variant: 'warning' },
  ACCEPTED: { label: 'Qabul qilindi', variant: 'success' },
  REJECTED: { label: 'Rad etildi', variant: 'neutral' },
};

export function OfferStatusBadge({ status }: { status: OfferStatus }) {
  const meta = offerStatusMeta[status];
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}

const verificationStatusMeta: Record<VerificationStatus, { label: string; variant: BadgeVariant }> = {
  DRAFT: { label: 'Qoralama', variant: 'neutral' },
  PENDING: { label: 'Tekshirilmoqda', variant: 'warning' },
  APPROVED: { label: 'Tasdiqlangan', variant: 'success' },
  REJECTED: { label: 'Rad etilgan', variant: 'danger' },
  BLOCKED: { label: 'Bloklangan', variant: 'danger' },
};

export function VerificationStatusBadge({ status }: { status: VerificationStatus }) {
  const meta = verificationStatusMeta[status];
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}
