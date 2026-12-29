import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { AccountEntry } from '@/components/auth/AccountEntry';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { AdminDashboardPage } from '@/pages/AdminDashboardPage';
import { ClientProfilePage } from '@/pages/ClientProfilePage';
import { CreateOrderPage } from '@/pages/CreateOrderPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { MasterDashboardPage } from '@/pages/MasterDashboardPage';
import { MasterDetailPage } from '@/pages/MasterDetailPage';
import { MasterOnboardingPage } from '@/pages/MasterOnboardingPage';
import { MasterProfileEditPage } from '@/pages/MasterProfileEditPage';
import { MastersPage } from '@/pages/MastersPage';
import { MyOrdersPage } from '@/pages/MyOrdersPage';
import { OrderDetailPage } from '@/pages/OrderDetailPage';
import { RegisterPage } from '@/pages/RegisterPage';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AccountEntry>
          <AppLayout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Public catalog & profile */}
              <Route path="/masters" element={<MastersPage />} />
              <Route path="/masters/:id" element={<MasterDetailPage />} />

              {/* Client order flow */}
              <Route
                path="/orders/new"
                element={
                  <ProtectedRoute>
                    <RoleGuard allowedRoles={['CLIENT']} verifyPhone>
                      <CreateOrderPage />
                    </RoleGuard>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders/my"
                element={
                  <ProtectedRoute>
                    <RoleGuard allowedRoles={['CLIENT']}>
                      <MyOrdersPage />
                    </RoleGuard>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ClientProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/orders/:id"
                element={
                  <ProtectedRoute>
                    <OrderDetailPage />
                  </ProtectedRoute>
                }
              />

              {/* Master flow */}
              <Route
                path="/master/onboarding"
                element={
                  <ProtectedRoute>
                    <RoleGuard allowedRoles={['MASTER']}>
                      <MasterOnboardingPage />
                    </RoleGuard>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/master/dashboard"
                element={
                  <ProtectedRoute>
                    <RoleGuard allowedRoles={['MASTER']}>
                      <MasterDashboardPage />
                    </RoleGuard>
                  </ProtectedRoute>
                }
              />
              <Route path="/master/feed" element={<Navigate to="/master/dashboard" replace />} />
              <Route
                path="/master/profile"
                element={
                  <ProtectedRoute>
                    <RoleGuard allowedRoles={['MASTER']}>
                      <MasterProfileEditPage />
                    </RoleGuard>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute>
                    <RoleGuard allowedRoles={['ADMIN']}>
                      <AdminDashboardPage />
                    </RoleGuard>
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
          </AccountEntry>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
