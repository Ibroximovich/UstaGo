import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { VerifyPhone } from './AccountEntry';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import type { UserRole } from '@/types';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  verifyPhone?: boolean;
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children, verifyPhone }: RoleGuardProps) {
  const { role, user } = useAuth();
  const clientAccess = user && user.role !== 'ADMIN' && allowedRoles.includes('CLIENT');

  if (!role || (!clientAccess && !allowedRoles.includes(role))) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16">
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-rose-600" />}
          title="Ruxsat cheklangan"
          description="Bu bo‘limga kirish uchun sizning hisob rolingiz yetarli emas."
          action={
            <Link to="/">
              <Button variant="primary">Bosh sahifaga qaytish</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (verifyPhone && !user?.phoneVerifiedAt) return <VerifyPhone embedded />;
  return <>{children}</>;
}
