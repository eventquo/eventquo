import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/hooks/useAuth";
import { ROUTES, REDIRECTS } from "@/lib/routes";
import Redirect from "@/components/Redirect";
import Index from "./pages/Index";
import About from "./pages/About";
import Pricing from "./pages/Pricing";
import FeatureContacts from "./pages/FeatureContacts";
import FeatureVendors from "./pages/FeatureVendors";
import FeatureEvents from "./pages/FeatureEvents";
import FeatureTaskFlows from "./pages/FeatureTaskFlows";
import FeatureGuestSeating from "./pages/FeatureGuestSeating";
import FeatureEmailMarketing from "./pages/FeatureEmailMarketing";
import FeatureAccounting from "./pages/FeatureAccounting";
import FeatureMobileApp from "./pages/FeatureMobileApp";
import Features from "./pages/Features";

import Contact from "./pages/Contact";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import ClientTrips from "./pages/ClientTrips";
import ClientTripDetail from "./pages/ClientTripDetail";
import ClientLayout from "./components/client/ClientLayout";
import ClientEvents from "./pages/client/ClientEvents";
import ClientInvoices from "./pages/client/ClientInvoices";
import ClientProfile from "./pages/client/ClientProfile";
import ClientAgreements from "./pages/client/ClientAgreements";
import ClientForms from "./pages/client/ClientForms";
import ClientMessages from "./pages/client/ClientMessages";
import ClientTodos from "./pages/client/ClientTodos";
import ClientGuestList from "./pages/client/ClientGuestList";
import ClientApprovals from "./pages/client/ClientApprovals";
import ClientWeddingWebsite from "./pages/client/ClientWeddingWebsite";
import PublicWeddingWebsite from "./pages/PublicWeddingWebsite";
import AdminLayout from "./components/admin/AdminLayout";
import AdminClients from "./pages/admin/AdminClients";
import AdminClientDetail from "./pages/admin/AdminClientDetail";
import AdminTrips from "./pages/admin/AdminTrips";
import AdminTripDetail from "./pages/admin/AdminTripDetail";
import AdminVendors from "./pages/admin/AdminVendors";
import AdminForms from "./pages/admin/AdminForms";
import AdminFormDetail from "./pages/admin/AdminFormDetail";
import AdminVendorDetail from "./pages/admin/AdminVendorDetail";
import AdminPayments from "./pages/admin/AdminPayments";
import AdminMessages from "./pages/admin/AdminMessages";
import AdminInbox from "./pages/admin/AdminInbox";
import AdminConversations from "./pages/admin/AdminConversations";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProfile from "./pages/admin/AdminProfile";
import AdminBilling from "./pages/admin/AdminBilling";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminStaff from "./pages/admin/AdminStaff";
import AdminStaffPreview from "./pages/admin/AdminStaffPreview";
import AdminTodos from "./pages/admin/AdminTodos";
import AdminTodoDetail from "./pages/admin/AdminTodoDetail";
import AdminFlows from "./pages/admin/AdminFlows";
import AdminFlowDetail from "./pages/admin/AdminFlowDetail";
import AdminFloorPlan from "./pages/admin/AdminFloorPlan";
import ClientFloorPlan from "./pages/client/ClientFloorPlan";
import AdminRentals from "./pages/admin/AdminRentals";
import AdminRentalOrderDetail from "./pages/admin/AdminRentalOrderDetail";
import AdminLearn from "./pages/admin/AdminLearn";
import SuperAdminLayout from "./components/super-admin/SuperAdminLayout";
import SuperAdminOverview from "./pages/super-admin/SuperAdminOverview";
import SuperAdminPlannerDetail from "./pages/super-admin/SuperAdminPlannerDetail";
import SuperAdminLeads from "./pages/super-admin/SuperAdminLeads";
import SuperAdminSubscriptions from "./pages/super-admin/SuperAdminSubscriptions";
import SuperAdminSupport from "./pages/super-admin/SuperAdminSupport";
import SuperAdminMemos from "./pages/super-admin/SuperAdminMemos";
import SuperAdminBetaTesters from "./pages/super-admin/SuperAdminBetaTesters";
import SuperAdminBugReports from "./pages/super-admin/SuperAdminBugReports";
import SuperAdminTeam from "./pages/super-admin/SuperAdminTeam";
import SuperAdminFormAttempts from "./pages/super-admin/SuperAdminFormAttempts";
import SuperAdminLearning from "./pages/super-admin/SuperAdminLearning";
import SuperAdminHelpCenter from "./pages/super-admin/SuperAdminHelpCenter";
import SuperAdminUsers from "./pages/super-admin/SuperAdminUsers";
import SuperAdminSiteSettings from "./pages/super-admin/SuperAdminSiteSettings";
import SuperAdminReferrals from "./pages/super-admin/SuperAdminReferrals";
import SuperAdminReferralSettings from "./pages/super-admin/SuperAdminReferralSettings";
import ReferrerLayout from "./components/referrer/ReferrerLayout";
import ReferrerDashboard from "./pages/referrer/ReferrerDashboard";
import ReferrerReferrals from "./pages/referrer/ReferrerReferrals";
import ReferrerPayouts from "./pages/referrer/ReferrerPayouts";
import ReferrerAgreement from "./pages/referrer/ReferrerAgreement";
import BetaSignup from "./pages/BetaSignup";
import BetaFull from "./pages/BetaFull";
import KnownIssues from "./pages/KnownIssues";
import HelpCenter from "./pages/HelpCenter";
import Privacy from "./pages/Privacy";
import Conditions from "./pages/Conditions";
import NotFound from "./pages/NotFound";
import PublicForm from "./pages/PublicForm";
import VendorLayout from "./components/vendor/VendorLayout";
import VendorEvents from "./pages/vendor/VendorEvents";
import VendorMessages from "./pages/vendor/VendorMessages";
import VendorEventDetail from "./pages/VendorEventDetail";
import ImpersonationBanner from "./components/ImpersonationBanner";
import StaffLayout from "./components/staff/StaffLayout";
import StaffDashboard from "./pages/staff/StaffDashboard";
import StaffEvents from "./pages/staff/StaffEvents";
import StaffEventDetail from "./pages/staff/StaffEventDetail";
import StaffOpenShifts from "./pages/staff/StaffOpenShifts";
import StaffProfile from "./pages/staff/StaffProfile";
import StaffCommunications from "./pages/staff/StaffCommunications";
import StaffDocuments from "./pages/staff/StaffDocuments";
import BookingWizard from "./pages/BookingWizard";
import RentalOrderBooking from "./pages/RentalOrderBooking";
import RsvpPortal from "./pages/RsvpPortal";
import BookDemo from "./pages/BookDemo";
import AccountWizard from "./pages/AccountWizard";
import SignupConfirm from "./pages/SignupConfirm";
import ResetPassword from "./pages/ResetPassword";
import EmailCallback from "./pages/EmailCallback";
import Unsubscribe from "./pages/Unsubscribe";
import { usePageTracker } from "./hooks/usePageTracker";
import ChatBubble from "./components/chat/ChatBubble";


const queryClient = new QueryClient();

const PageTracker = () => { usePageTracker(); return null; };

const PUBLIC_PATHS = [
  "/",
  ROUTES.about, ROUTES.contact, ROUTES.auth, ROUTES.beta,
  ROUTES.knownIssues, ROUTES.pricing, ROUTES.demo, ROUTES.help,
  ROUTES.features, ROUTES.featureContacts, ROUTES.featureVendors,
  ROUTES.featureEvents, ROUTES.featureTaskFlows, ROUTES.featureGuestSeating, ROUTES.featureEmailMarketing,
  ROUTES.featureAccounting, ROUTES.featureMobileApp,
  ROUTES.privacy, ROUTES.conditions,
];

const PublicChatWidget = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const isEmbed = searchParams.get("embed") === "1";
  const isPublic = PUBLIC_PATHS.includes(location.pathname) || location.pathname.startsWith("/forms/");
  if (!isPublic || isEmbed) return null;
  return <ChatBubble />;
};

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <PageTracker />
            <PublicChatWidget />
            
            <ImpersonationBanner />
            <Routes>
              {/* Public pages — long-tail SEO URLs */}
              <Route path="/" element={<Index />} />
              <Route path={ROUTES.about} element={<About />} />
              <Route path={ROUTES.pricing} element={<Pricing />} />
              <Route path={ROUTES.features} element={<Features />} />
              <Route path={ROUTES.featureContacts} element={<FeatureContacts />} />
              <Route path={ROUTES.featureVendors} element={<FeatureVendors />} />
              <Route path={ROUTES.featureEvents} element={<FeatureEvents />} />
              <Route path={ROUTES.featureTaskFlows} element={<FeatureTaskFlows />} />
              <Route path={ROUTES.featureGuestSeating} element={<FeatureGuestSeating />} />
              <Route path={ROUTES.featureEmailMarketing} element={<FeatureEmailMarketing />} />
              <Route path={ROUTES.featureAccounting} element={<FeatureAccounting />} />
              <Route path={ROUTES.featureMobileApp} element={<FeatureMobileApp />} />
              
              <Route path={ROUTES.contact} element={<Contact />} />
              <Route path="/auth" element={<Auth />} />
              <Route path={ROUTES.beta} element={<BetaSignup />} />
              <Route path="/beta-full" element={<BetaFull />} />
              <Route path={ROUTES.privacy} element={<Privacy />} />
              <Route path={ROUTES.conditions} element={<Conditions />} />
              <Route path="/forms/:formId" element={<PublicForm />} />
              <Route path={ROUTES.knownIssues} element={<KnownIssues />} />
              <Route path="/book/:token" element={<BookingWizard />} />
              <Route path="/rental-order/:token" element={<RentalOrderBooking />} />
              <Route path="/rsvp/:eventId" element={<RsvpPortal />} />
              <Route path="/w/:slug" element={<PublicWeddingWebsite />} />
              <Route path="/signup-confirm" element={<SignupConfirm />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/email-callback" element={<EmailCallback />} />
              <Route path={ROUTES.demo} element={<BookDemo />} />
              <Route path="/unsubscribe" element={<Unsubscribe />} />
              <Route path="/setup" element={<AccountWizard />} />
              <Route path={ROUTES.help} element={<HelpCenter />} />

              {/* Legacy redirects */}
              {Object.keys(REDIRECTS).map((oldPath) => (
                <Route key={oldPath} path={oldPath} element={<Redirect />} />
              ))}

              {/* Dashboard redirect */}
              <Route path="/dashboard" element={<Dashboard />} />

              {/* Client portal */}
              <Route path="/portal" element={<ClientLayout />}>
                <Route index element={<ClientEvents />} />
                <Route path="todos" element={<ClientTodos />} />
                <Route path="forms" element={<ClientForms />} />
                <Route path="invoices" element={<ClientInvoices />} />
                <Route path="agreements" element={<ClientAgreements />} />
                <Route path="guests" element={<ClientGuestList />} />
                <Route path="approvals" element={<ClientApprovals />} />
                <Route path="messages" element={<ClientMessages />} />
                <Route path="profile" element={<ClientProfile />} />
                <Route path="events/:tripId/wedding-website" element={<ClientWeddingWebsite />} />
                <Route path="events/:tripId" element={<ClientTripDetail />} />
              </Route>
              <Route path="/my-trips" element={<ClientTrips />} />
              <Route path="/my-trips/:tripId" element={<ClientTripDetail />} />

              {/* Vendor portal */}
              <Route path="/vendor-portal" element={<VendorLayout />}>
                <Route index element={<VendorEvents />} />
                <Route path="messages" element={<VendorMessages />} />
                <Route path="events/:tripId" element={<VendorEventDetail />} />
              </Route>

              {/* Staff portal */}
              <Route path="/staff" element={<StaffLayout />}>
                <Route index element={<StaffDashboard />} />
                <Route path="events" element={<StaffEvents />} />
                <Route path="events/:tripId" element={<StaffEventDetail />} />
                <Route path="shifts" element={<StaffOpenShifts />} />
                <Route path="profile" element={<StaffProfile />} />
                <Route path="communications" element={<StaffCommunications />} />
                <Route path="documents" element={<StaffDocuments />} />
              </Route>

              {/* Full-screen pages outside layout */}
              <Route path="/admin/events/:tripId/floor-plan/:planId" element={<AdminFloorPlan />} />
              <Route path="/portal/events/:tripId/floor-plan/:planId" element={<ClientFloorPlan />} />
              <Route path="/admin/staff/preview" element={<AdminStaffPreview />} />
              <Route path="/admin/flows/:flowId" element={<AdminFlowDetail />} />

              {/* Admin CRM */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="clients" element={<AdminClients />} />
                <Route path="clients/:clientId" element={<AdminClientDetail />} />
                <Route path="events" element={<AdminTrips />} />
                <Route path="events/:tripId" element={<AdminTripDetail />} />
                <Route path="events/:tripId/preview" element={<ClientTripDetail previewMode />} />
                <Route path="events/:tripId/staff-preview" element={<StaffEventDetail previewMode />} />
                <Route path="vendors" element={<AdminVendors />} />
                <Route path="vendors/:vendorId" element={<AdminVendorDetail />} />
                <Route path="forms" element={<AdminForms />} />
                <Route path="forms/:formId" element={<AdminFormDetail />} />
                <Route path="payments" element={<AdminPayments />} />
                <Route path="conversations" element={<AdminConversations />} />
                <Route path="inbox" element={<AdminConversations />} />
                <Route path="messages" element={<AdminConversations />} />
                <Route path="profile" element={<AdminProfile />} />
                <Route path="billing" element={<AdminBilling />} />
                <Route path="settings" element={<AdminSettings />} />
                <Route path="staff" element={<AdminStaff />} />
                <Route path="todos" element={<AdminTodos />} />
                <Route path="todos/:id" element={<AdminTodoDetail />} />
                <Route path="flows" element={<AdminFlows />} />
                
                <Route path="learn" element={<AdminLearn />} />
                <Route path="rentals" element={<AdminRentals />} />
                <Route path="rentals/:orderId" element={<AdminRentalOrderDetail />} />
              </Route>

              {/* Super Admin Platform */}
              <Route path="/super-admin" element={<SuperAdminLayout />}>
                <Route index element={<SuperAdminOverview />} />
                <Route path="subscriptions" element={<SuperAdminSubscriptions />} />
                <Route path="subscriptions/:orgId" element={<SuperAdminPlannerDetail />} />
                <Route path="support" element={<SuperAdminSupport />} />
                <Route path="memos" element={<SuperAdminMemos />} />
                <Route path="beta-testers" element={<SuperAdminBetaTesters />} />
                <Route path="bugs" element={<SuperAdminBugReports />} />
                <Route path="team" element={<SuperAdminTeam />} />
                <Route path="form-attempts" element={<SuperAdminFormAttempts />} />
                <Route path="learning" element={<SuperAdminLearning />} />
                <Route path="users" element={<SuperAdminUsers />} />
                <Route path="help-center" element={<SuperAdminHelpCenter />} />
                <Route path="settings" element={<SuperAdminSiteSettings />} />
                <Route path="referrals" element={<SuperAdminReferrals />} />
                <Route path="referral-settings" element={<SuperAdminReferralSettings />} />
              </Route>

              {/* Referrer portal */}
              <Route path="/referrer" element={<ReferrerLayout />}>
                <Route index element={<ReferrerDashboard />} />
                <Route path="referrals" element={<ReferrerReferrals />} />
                <Route path="payouts" element={<ReferrerPayouts />} />
                <Route path="agreement" element={<ReferrerAgreement />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
