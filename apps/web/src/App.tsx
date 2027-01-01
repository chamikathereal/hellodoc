import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BackendStartupGate } from '@/components/backend-startup-gate';
import { ClinicLayout } from '@/layouts/clinic-layout';
import { PlatformLayout } from '@/layouts/platform-layout';
import { ClinicAuthProvider, PlatformAuthProvider } from '@/lib/auth';
import { DashboardPage } from '@/pages/dashboard-page';
import { DoctorDetailPage } from '@/pages/doctor-detail-page';
import { DoctorFormPage } from '@/pages/doctor-form-page';
import { DoctorsPage } from '@/pages/doctors-page';
import { HomePage } from '@/pages/home-page';
import { LoginPage } from '@/pages/login-page';
import { PlatformAdminPage } from '@/pages/platform-admin-page';
import { PlatformClinicDetailPage } from '@/pages/platform-clinic-detail-page';
import { PlatformSmsGatewayPage } from '@/pages/platform-sms-gateway-page';
import { PlatformLabTemplatesPage } from '@/pages/platform-lab-templates-page';
import {
  PlatformConditionsPage,
  PlatformPauseReasonsPage,
  PlatformQualificationsPage,
  PlatformRelationshipsPage,
  PlatformSpecializationsPage,
} from '@/pages/platform-catalog-page';
import { RegisterPage } from '@/pages/register-page';
import { BillingReportsPage } from '@/pages/billing-reports-page';
import { BillingSettingsPage } from '@/pages/billing-settings-page';
import { FinanceBanksPage } from '@/pages/finance-banks-page';
import { FinanceCashBookPage } from '@/pages/finance-cash-book-page';
import { FinanceCashDrawerPage } from '@/pages/finance-cash-drawer-page';
import { FinanceChequesPage } from '@/pages/finance-cheques-page';
import { FinanceLedgerPage } from '@/pages/finance-ledger-page';
import { FinanceOutstandingPage } from '@/pages/finance-outstanding-page';
import { CashierAcceptPage } from '@/pages/cashier-accept-page';
import { ChangePasswordPage } from '@/pages/change-password-page';
import { InvoiceDetailPage } from '@/pages/invoice-detail-page';
import { InvoiceFormPage } from '@/pages/invoice-form-page';
import { InvoicesPage } from '@/pages/invoices-page';
import { PosPage } from '@/pages/pos-page';
import { PaymentsPage } from '@/pages/payments-page';
import { ServicesPage } from '@/pages/services-page';
import { GrnsPage } from '@/pages/grns-page';
import { LabExpensesPage } from '@/pages/lab-expenses-page';
import { LabOrdersPage } from '@/pages/lab-orders-page';
import { LabServicesPage } from '@/pages/lab-services-page';
import { StockLedgerPage } from '@/pages/stock-ledger-page';
import { StockItemBatchesPage } from '@/pages/stock-item-batches-page';
import { StockMasterPage } from '@/pages/stock-master-page';
import { SupplierCashbookPage } from '@/pages/supplier-cashbook-page';
import { SupplierProfilePage } from '@/pages/supplier-profile-page';
import { AppointmentDetailPage } from '@/pages/appointment-detail-page';
import { AppointmentFormPage } from '@/pages/appointment-form-page';
import { AppointmentsPage } from '@/pages/appointments-page';
import { PatientDetailPage } from '@/pages/patient-detail-page';
import { PatientFormPage } from '@/pages/patient-form-page';
import { PatientsPage } from '@/pages/patients-page';
import { DoctorAcceptPage } from '@/pages/doctor-accept-page';
import { DoctorCalendarPage } from '@/pages/doctor-calendar-page';
import { DoctorWorklistPage } from '@/pages/doctor-worklist-page';
import { ConsultationPage } from '@/pages/consultation-page';
import { NotificationSettingsPage } from '@/pages/notification-settings-page';
import { NotificationsPage } from '@/pages/notifications-page';
import { PublicTrackPage } from '@/pages/public-track-page';
import { SessionDetailPage } from '@/pages/session-detail-page';
import { SessionFormPage } from '@/pages/session-form-page';
import { SessionQueuePage } from '@/pages/session-queue-page';
import { SessionsPage } from '@/pages/sessions-page';

const queryClient = new QueryClient();

function RedirectClinicSms() {
  const { tenantId } = useParams();
  return <Navigate to={`/platform-admin/clinics/${tenantId ?? ''}`} replace />;
}

export default function App() {
  return (
    <BackendStartupGate>
      <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <ClinicAuthProvider>
            <PlatformAuthProvider>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/track/:token" element={<PublicTrackPage />} />
                <Route path="/login/track/:token" element={<PublicTrackPage />} />
                <Route path="/doctor/accept" element={<DoctorAcceptPage />} />
                <Route path="/cashier/accept" element={<CashierAcceptPage />} />
                <Route path="/receptionist/accept" element={<CashierAcceptPage />} />
                <Route element={<PlatformLayout />}>
                  <Route path="/platform-admin" element={<PlatformAdminPage />} />
                  <Route path="/platform-admin/sms-gateway" element={<PlatformSmsGatewayPage />} />
                  <Route
                    path="/platform-admin/clinics/:tenantId/sms"
                    element={<RedirectClinicSms />}
                  />
                  <Route
                    path="/platform-admin/clinics/:tenantId"
                    element={<PlatformClinicDetailPage />}
                  />
                  <Route
                    path="/platform-admin/specializations"
                    element={<PlatformSpecializationsPage />}
                  />
                  <Route
                    path="/platform-admin/qualifications"
                    element={<PlatformQualificationsPage />}
                  />
                  <Route
                    path="/platform-admin/relationships"
                    element={<PlatformRelationshipsPage />}
                  />
                  <Route
                    path="/platform-admin/pause-reasons"
                    element={<PlatformPauseReasonsPage />}
                  />
                  <Route
                    path="/platform-admin/conditions"
                    element={<PlatformConditionsPage />}
                  />
                  <Route
                    path="/platform-admin/lab-templates"
                    element={<PlatformLabTemplatesPage />}
                  />
                </Route>

                  <Route element={<ClinicLayout />}>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/change-password" element={<ChangePasswordPage />} />
                    <Route path="/doctors" element={<DoctorsPage />} />
                    <Route path="/doctors/new" element={<DoctorFormPage />} />
                    <Route path="/doctors/:id" element={<DoctorDetailPage />} />
                    <Route path="/doctors/:id/edit" element={<DoctorFormPage />} />
                    <Route path="/sessions" element={<SessionsPage />} />
                    <Route path="/sessions/new" element={<SessionFormPage />} />
                    <Route path="/sessions/:id" element={<SessionDetailPage />} />
                    <Route path="/sessions/:id/queue" element={<SessionQueuePage />} />
                    <Route path="/patients" element={<PatientsPage />} />
                    <Route path="/patients/new" element={<PatientFormPage />} />
                    <Route path="/patients/:id" element={<PatientDetailPage />} />
                    <Route path="/patients/:id/edit" element={<PatientFormPage />} />
                    <Route path="/appointments" element={<AppointmentsPage />} />
                    <Route path="/appointments/new" element={<AppointmentFormPage />} />
                    <Route path="/appointments/:id" element={<AppointmentDetailPage />} />
                    <Route path="/doctor/worklist" element={<DoctorWorklistPage />} />
                    <Route path="/doctor/calendar" element={<DoctorCalendarPage />} />
                    <Route path="/consultations/:id" element={<ConsultationPage />} />
                    <Route path="/pos" element={<PosPage />} />
                    <Route path="/billing/invoices" element={<InvoicesPage />} />
                    <Route path="/billing/invoices/new" element={<InvoiceFormPage />} />
                    <Route path="/billing/invoices/:id" element={<InvoiceDetailPage />} />
                    <Route path="/billing/services" element={<ServicesPage />} />
                    <Route path="/billing/payments" element={<PaymentsPage />} />
                    <Route path="/billing/reports" element={<BillingReportsPage />} />
                    <Route path="/finance" element={<Navigate to="/finance/cash-drawer" replace />} />
                    <Route path="/finance/cash-book" element={<FinanceCashBookPage />} />
                    <Route path="/finance/cash-drawer" element={<FinanceCashDrawerPage />} />
                    <Route path="/finance/banks" element={<FinanceBanksPage />} />
                    <Route path="/finance/ledger" element={<FinanceLedgerPage />} />
                    <Route path="/finance/cheques" element={<FinanceChequesPage />} />
                    <Route path="/finance/outstanding" element={<FinanceOutstandingPage />} />
                    <Route path="/suppliers" element={<SupplierCashbookPage defaultTab="suppliers" />} />
                    <Route path="/suppliers/cashbook" element={<SupplierCashbookPage defaultTab="outstanding" />} />
                    <Route path="/suppliers/:id" element={<SupplierProfilePage />} />
                    <Route path="/inventory/stock-master" element={<StockMasterPage />} />
              <Route path="/inventory/stock-master/:id/batches" element={<StockItemBatchesPage />} />
                    <Route path="/inventory/grns" element={<GrnsPage />} />
                    <Route path="/inventory/stock-ledger" element={<StockLedgerPage />} />
                    <Route path="/lab/orders" element={<LabOrdersPage />} />
                    <Route path="/lab/services" element={<LabServicesPage />} />
                    <Route path="/lab/expenses" element={<LabExpensesPage />} />
                    <Route path="/settings/billing" element={<BillingSettingsPage />} />
                    <Route path="/settings/security" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/notifications" element={<NotificationsPage />} />
                    <Route path="/settings/notifications" element={<NotificationSettingsPage />} />
                  </Route>

                  <Route path="/settings" element={<Navigate to="/settings/notifications" replace />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </PlatformAuthProvider>
            </ClinicAuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </BackendStartupGate>
  );
}
