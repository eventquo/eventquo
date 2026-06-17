import { Suspense, lazy } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/hooks/useAuth";
import { ROUTES, REDIRECTS } from "@/lib/routes";
import Redirect from "@/components/Redirect";
import ExternalRedirect from "@/components/ExternalRedirect";
import AppHostGuard from "@/components/AppHostGuard";
import FullPageLoader from "@/components/FullPageLoader";
import AppLanding from "./pages/AppLanding";
import ImpersonationBanner from "./components/ImpersonationBanner";
import { usePageTracker } from "./hooks/usePageTracker";
import ChatBubble from "./components/chat/ChatBubble";

/* ── Lazy-loaded pages ─────────────────────────────── */
const About = lazy(() => import("./pages/About"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Features = lazy(() => import("./pages/Features"));
const FeatureContacts = lazy(() => import("./pages/FeatureContacts"));
const FeatureVendors = lazy(() => import("./pages/FeatureVendors"));
const FeatureEvents = lazy(() => import("./pages/FeatureEvents"));
const FeatureTaskFlows = lazy(() => import("./pages/FeatureTaskFlows"));
const FeatureGuestSeating = lazy(() => import("./pages/FeatureGuestSeating"));
const FeatureEmailMarketing = lazy(() => import("./pages/FeatureEmailMarketing"));
const FeatureAccounting = lazy(() => import("./pages/FeatureAccounting"));
const FeatureMobileApp = lazy(() => import("./pages/FeatureMobileApp"));
const FeatureAi = lazy(() => import("./pages/FeatureAi"));
const QuoModes = lazy(() => import("./pages/QuoModes"));
const ModePhotoQuo = lazy(() => import("./pages/ModePhotoQuo"));
const ModePlannerQuo = lazy(() => import("./pages/ModePlannerQuo"));
const Contact = lazy(() => import("./pages/Contact"));
const Auth = lazy(() => import("./pages/Auth"));
const CompleteProfile = lazy(() => import("./pages/CompleteProfile"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const SelectOrg = lazy(() => import("./pages/SelectOrg"));
const ClientTrips = lazy(() => import("./pages/ClientTrips"));
const ClientTripDetail = lazy(() => import("./pages/ClientTripDetail"));
const ClientLayout = lazy(() => import("./components/client/ClientLayout"));
const ClientEvents = lazy(() => import("./pages/client/ClientEvents"));
const ClientInvoices = lazy(() => import("./pages/client/ClientInvoices"));
const ClientProfile = lazy(() => import("./pages/client/ClientProfile"));
const ClientAgreements = lazy(() => import("./pages/client/ClientAgreements"));
const ClientForms = lazy(() => import("./pages/client/ClientForms"));
const ClientMessages = lazy(() => import("./pages/client/ClientMessages"));
const ClientTodos = lazy(() => import("./pages/client/ClientTodos"));
const ClientGuestList = lazy(() => import("./pages/client/ClientGuestList"));
const ClientApprovals = lazy(() => import("./pages/client/ClientApprovals"));
const ClientGallery = lazy(() => import("./pages/client/ClientGallery"));
const ClientFiles = lazy(() => import("./pages/client/ClientFiles"));
const ClientWeddingWebsite = lazy(() => import("./pages/client/ClientWeddingWebsite"));
const PublicWeddingWebsite = lazy(() => import("./pages/PublicWeddingWebsite"));
const AdminLayout = lazy(() => import("./components/admin/AdminLayout"));
const AdminClients = lazy(() => import("./pages/admin/AdminClients"));
const AdminClientDetail = lazy(() => import("./pages/admin/AdminClientDetail"));
const AdminCompanies = lazy(() => import("./pages/admin/AdminCompanies"));
const AdminCompanyDetail = lazy(() => import("./pages/admin/AdminCompanyDetail"));
const AdminTrips = lazy(() => import("./pages/admin/AdminTrips"));
const AdminTripDetail = lazy(() => import("./pages/admin/AdminTripDetail"));
const AdminVendors = lazy(() => import("./pages/admin/AdminVendors"));
const AdminForms = lazy(() => import("./pages/admin/AdminForms"));
const AdminFormDetail = lazy(() => import("./pages/admin/AdminFormDetail"));
const AdminVendorDetail = lazy(() => import("./pages/admin/AdminVendorDetail"));
const AdminPayments = lazy(() => import("./pages/admin/AdminPayments"));
const AdminProposalEditor = lazy(() => import("./pages/admin/AdminProposalEditor"));
const PublicProposal = lazy(() => import("./pages/PublicProposal"));
const AdminConversations = lazy(() => import("./pages/admin/AdminConversations"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminProfile = lazy(() => import("./pages/admin/AdminProfile"));
const AdminBilling = lazy(() => import("./pages/admin/AdminBilling"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const AdminStaff = lazy(() => import("./pages/admin/AdminStaff"));
const AdminStaffPreview = lazy(() => import("./pages/admin/AdminStaffPreview"));
const AdminTodos = lazy(() => import("./pages/admin/AdminTodos"));
const AdminTodoDetail = lazy(() => import("./pages/admin/AdminTodoDetail"));
const AdminFlows = lazy(() => import("./pages/admin/AdminFlows"));
const AdminFlowDetail = lazy(() => import("./pages/admin/AdminFlowDetail"));
const AdminFloorPlan = lazy(() => import("./pages/admin/AdminFloorPlan"));
const AdminItineraryDesigner = lazy(() => import("./pages/admin/AdminItineraryDesigner"));
const ClientFloorPlan = lazy(() => import("./pages/client/ClientFloorPlan"));
const AdminRentals = lazy(() => import("./pages/admin/AdminRentals"));
const AdminRentalOrderDetail = lazy(() => import("./pages/admin/AdminRentalOrderDetail"));
const AdminAppointments = lazy(() => import("./pages/admin/AdminAppointments"));
const AdminMigrationDashboard = lazy(() => import("./pages/admin/AdminMigrationDashboard"));
const MigrationTestFixtures = lazy(() => import("./pages/admin/MigrationTestFixtures"));
const AdminLearn = lazy(() => import("./pages/admin/AdminLearn"));
const AdminBatchReport = lazy(() => import("./pages/admin/AdminBatchReport"));
const AdminAgreements = lazy(() => import("./pages/admin/AdminAgreements"));
const TVDashboard = lazy(() => import("./pages/TVDashboard"));
const SuperAdminLayout = lazy(() => import("./components/super-admin/SuperAdminLayout"));
const SuperAdminOverview = lazy(() => import("./pages/super-admin/SuperAdminOverview"));
const SuperAdminPlannerDetail = lazy(() => import("./pages/super-admin/SuperAdminPlannerDetail"));
const SuperAdminLeads = lazy(() => import("./pages/super-admin/SuperAdminLeads"));
const SuperAdminSubscriptions = lazy(() => import("./pages/super-admin/SuperAdminSubscriptions"));
const SuperAdminSupport = lazy(() => import("./pages/super-admin/SuperAdminSupport"));
const SuperAdminMemos = lazy(() => import("./pages/super-admin/SuperAdminMemos"));
const SuperAdminBetaTesters = lazy(() => import("./pages/super-admin/SuperAdminBetaTesters"));
const SuperAdminBugReports = lazy(() => import("./pages/super-admin/SuperAdminBugReports"));
const SuperAdminTeam = lazy(() => import("./pages/super-admin/SuperAdminTeam"));
const SuperAdminFormAttempts = lazy(() => import("./pages/super-admin/SuperAdminFormAttempts"));
const SuperAdminLearning = lazy(() => import("./pages/super-admin/SuperAdminLearning"));
const SuperAdminHelpCenter = lazy(() => import("./pages/super-admin/SuperAdminHelpCenter"));
const SuperAdminUsers = lazy(() => import("./pages/super-admin/SuperAdminUsers"));
const SuperAdminSiteSettings = lazy(() => import("./pages/super-admin/SuperAdminSiteSettings"));
const SuperAdminReferrals = lazy(() => import("./pages/super-admin/SuperAdminReferrals"));
const SuperAdminReferralSettings = lazy(() => import("./pages/super-admin/SuperAdminReferralSettings"));
const SuperAdminPartners = lazy(() => import("./pages/super-admin/SuperAdminPartners"));
const SuperAdminPartnerDetail = lazy(() => import("./pages/super-admin/SuperAdminPartnerDetail"));
const PublicPartner = lazy(() => import("./pages/PublicPartner"));
const ReferrerLayout = lazy(() => import("./components/referrer/ReferrerLayout"));
const ReferrerDashboard = lazy(() => import("./pages/referrer/ReferrerDashboard"));
const ReferrerReferrals = lazy(() => import("./pages/referrer/ReferrerReferrals"));
const ReferrerPayouts = lazy(() => import("./pages/referrer/ReferrerPayouts"));
const ReferrerAgreement = lazy(() => import("./pages/referrer/ReferrerAgreement"));
const PartnerPortalLayout = lazy(() => import("./components/partner/PartnerPortalLayout"));
const PartnerDashboard = lazy(() => import("./pages/partner/PartnerDashboard"));
const PartnerMembers = lazy(() => import("./pages/partner/PartnerMembers"));
const PartnerStudents = lazy(() => import("./pages/partner/PartnerStudents"));
const PartnerSupport = lazy(() => import("./pages/partner/PartnerSupport"));
const AdminSupport = lazy(() => import("./pages/admin/AdminSupport"));
const ClientSupport = lazy(() => import("./pages/client/ClientSupport"));
const VendorSupport = lazy(() => import("./pages/vendor/VendorSupport"));
const StaffSupport = lazy(() => import("./pages/staff/StaffSupport"));
const SuperAdminTickets = lazy(() => import("./pages/super-admin/SuperAdminTickets"));
const SuperAdminTicketSettings = lazy(() => import("./pages/super-admin/SuperAdminTicketSettings"));
const BetaSignup = lazy(() => import("./pages/BetaSignup"));
const BetaFull = lazy(() => import("./pages/BetaFull"));
const KnownIssues = lazy(() => import("./pages/KnownIssues"));
const HelpCenter = lazy(() => import("./pages/HelpCenter"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Conditions = lazy(() => import("./pages/Conditions"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PublicForm = lazy(() => import("./pages/PublicForm"));
const VendorLayout = lazy(() => import("./components/vendor/VendorLayout"));
const VendorEvents = lazy(() => import("./pages/vendor/VendorEvents"));
const VendorMessages = lazy(() => import("./pages/vendor/VendorMessages"));
const VendorEventDetail = lazy(() => import("./pages/VendorEventDetail"));
const StaffLayout = lazy(() => import("./components/staff/StaffLayout"));
const StaffDashboard = lazy(() => import("./pages/staff/StaffDashboard"));
const StaffEvents = lazy(() => import("./pages/staff/StaffEvents"));
const StaffEventDetail = lazy(() => import("./pages/staff/StaffEventDetail"));
const StaffOpenShifts = lazy(() => import("./pages/staff/StaffOpenShifts"));
const StaffProfile = lazy(() => import("./pages/staff/StaffProfile"));
const StaffCommunications = lazy(() => import("./pages/staff/StaffCommunications"));
const StaffDocuments = lazy(() => import("./pages/staff/StaffDocuments"));
const BookingWizard = lazy(() => import("./pages/BookingWizard"));
const RentalOrderBooking = lazy(() => import("./pages/RentalOrderBooking"));
const RsvpPortal = lazy(() => import("./pages/RsvpPortal"));
const BookDemo = lazy(() => import("./pages/BookDemo"));
const AccountWizard = lazy(() => import("./pages/AccountWizard"));
const SignupConfirm = lazy(() => import("./pages/SignupConfirm"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const EmailCallback = lazy(() => import("./pages/EmailCallback"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));
const AdminStripeIntegration = lazy(() => import("./pages/admin/AdminStripeIntegration"));
const PublicBookingPage = lazy(() => import("./pages/PublicBookingPage"));
const ManageAppointment = lazy(() => import("./pages/ManageAppointment"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPost = lazy(() => import("./pages/BlogPost"));
const SuperAdminBlog = lazy(() => import("./pages/super-admin/SuperAdminBlog"));
const SuperAdminBlogEditor = lazy(() => import("./pages/super-admin/SuperAdminBlogEditor"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,           // reuse data across navigations for 1 min
      gcTime: 5 * 60_000,          // keep cache around for 5 min
      refetchOnWindowFocus: false, // don't refetch on every tab switch
      refetchOnMount: false,       // reuse cache when remounting (huge for nav)
      retry: 1,
    },
  },
});

const PageTracker = () => { usePageTracker(); return null; };

const PUBLIC_PATHS = [
  "/",
  ROUTES.about, ROUTES.contact, ROUTES.auth, ROUTES.beta,
  ROUTES.knownIssues, ROUTES.pricing, ROUTES.demo, ROUTES.help,
  ROUTES.features, ROUTES.featureContacts, ROUTES.featureVendors,
  ROUTES.featureEvents, ROUTES.featureTaskFlows, ROUTES.featureGuestSeating, ROUTES.featureEmailMarketing,
  ROUTES.featureAccounting, ROUTES.featureMobileApp, ROUTES.featureAi, ROUTES.modes, ROUTES.modePhoto, ROUTES.modePlanner,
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
  <ErrorBoundary>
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
            <AppHostGuard />
            <Suspense fallback={<div className="min-h-screen bg-background" />}>
              <Routes>
                {/* Root: app sign-in landing (marketing root lives on eventquo.com) */}
                <Route path="/" element={<AppLanding />} />

                {/* Marketing routes → 301-redirect to eventquo.com (separate project) */}
                <Route path={ROUTES.about} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.pricing} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.features} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureContacts} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureVendors} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureEvents} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureTaskFlows} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureGuestSeating} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureEmailMarketing} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureAccounting} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureMobileApp} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.featureAi} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.modes} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.modePhoto} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.modePlanner} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.contact} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.beta} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path="/beta-full" element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.privacy} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.conditions} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.knownIssues} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.demo} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.help} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path={ROUTES.blog} element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />
                <Route path="/blog/:slug" element={<ExternalRedirect toOrigin="https://eventquo.com" preservePath />} />

                {/* App + user-facing public routes — live on app.eventquo.com */}
                <Route path="/auth" element={<Auth />} />
                <Route path="/forms/:formId" element={<PublicForm />} />
                <Route path="/book/:token" element={<BookingWizard />} />
                <Route path="/rental-order/:token" element={<RentalOrderBooking />} />
                <Route path="/rsvp/:eventId" element={<RsvpPortal />} />
                <Route path="/w/:slug" element={<PublicWeddingWebsite />} />
                <Route path="/signup-confirm" element={<SignupConfirm />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/complete-profile" element={<CompleteProfile />} />
                <Route path="/select-org" element={<SelectOrg />} />
                <Route path="/email-callback" element={<EmailCallback />} />
                <Route path={ROUTES.demo} element={<BookDemo />} />
                <Route path="/unsubscribe" element={<Unsubscribe />} />
                <Route path="/schedule/:slug" element={<PublicBookingPage />} />
                <Route path="/appointment/manage/:token" element={<ManageAppointment />} />
                <Route path="/setup" element={<AccountWizard />} />
                <Route path={ROUTES.help} element={<HelpCenter />} />
                <Route path={ROUTES.blog} element={<Blog />} />
                <Route path="/blog/:slug" element={<BlogPost />} />
                <Route path="/tv" element={<TVDashboard />} />
                <Route path="/p/:token" element={<PublicProposal />} />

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
                  <Route path="gallery" element={<ClientGallery />} />
                  <Route path="files" element={<ClientFiles />} />
                  <Route path="messages" element={<ClientMessages />} />
                  <Route path="profile" element={<ClientProfile />} />
                  <Route path="support" element={<ClientSupport />} />
                  <Route path="events/:tripId/wedding-website" element={<ClientWeddingWebsite />} />
                  <Route path="events/:tripId" element={<ClientTripDetail />} />
                </Route>
                <Route path="/my-trips" element={<ClientTrips />} />
                <Route path="/my-trips/:tripId" element={<ClientTripDetail />} />

                {/* Vendor portal */}
                <Route path="/vendor-portal" element={<VendorLayout />}>
                  <Route index element={<VendorEvents />} />
                  <Route path="messages" element={<VendorMessages />} />
                  <Route path="support" element={<VendorSupport />} />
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
                  <Route path="support" element={<StaffSupport />} />
                </Route>

                {/* Full-screen pages outside layout */}
                <Route path="/admin/events/:tripId/floor-plan/:planId" element={<AdminFloorPlan />} />
                <Route path="/admin/itinerary-designs/:designId" element={<AdminItineraryDesigner />} />
                <Route path="/admin/budget-designs/:designId" element={<AdminItineraryDesigner />} />
                <Route path="/portal/events/:tripId/floor-plan/:planId" element={<ClientFloorPlan />} />
                <Route path="/admin/staff/preview" element={<AdminStaffPreview />} />
                <Route path="/admin/flows/:flowId" element={<AdminFlowDetail />} />
                <Route path="/admin/batches/:batchId" element={<AdminBatchReport />} />
                <Route path="/admin/migration-test-fixtures" element={<MigrationTestFixtures />} />
                <Route path="/super-admin/blog/:id" element={<SuperAdminBlogEditor />} />

                {/* Admin CRM */}
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route path="clients" element={<AdminClients />} />
                  <Route path="clients/:clientId" element={<AdminClientDetail />} />
                  <Route path="companies" element={<AdminCompanies />} />
                  <Route path="companies/:companyId" element={<AdminCompanyDetail />} />
                  <Route path="events" element={<AdminTrips />} />
                  <Route path="events/:tripId" element={<AdminTripDetail />} />
                  <Route path="events/:tripId/preview" element={<ClientTripDetail previewMode />} />
                  <Route path="events/:tripId/staff-preview" element={<StaffEventDetail previewMode />} />
                  <Route path="vendors" element={<AdminVendors />} />
                  <Route path="vendors/:vendorId" element={<AdminVendorDetail />} />
                  <Route path="forms" element={<AdminForms />} />
                  <Route path="forms/:formId" element={<AdminFormDetail />} />
                  <Route path="payments" element={<AdminPayments />} />
                  <Route path="proposals/:proposalId" element={<AdminProposalEditor />} />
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
                  <Route path="stripe" element={<AdminStripeIntegration />} />
                  <Route path="appointments" element={<AdminAppointments />} />
                  <Route path="migration-dashboard" element={<AdminMigrationDashboard />} />
                  <Route path="agreements" element={<AdminAgreements />} />
                  <Route path="support" element={<AdminSupport />} />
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
                  <Route path="partners" element={<SuperAdminPartners />} />
                  <Route path="partners/:id" element={<SuperAdminPartnerDetail />} />
                  <Route path="blog" element={<SuperAdminBlog />} />
                  <Route path="tickets" element={<SuperAdminTickets />} />
                  <Route path="tickets/settings" element={<SuperAdminTicketSettings />} />
                </Route>

                {/* Referrer portal */}
                <Route path="/referrer" element={<ReferrerLayout />}>
                  <Route index element={<ReferrerDashboard />} />
                  <Route path="referrals" element={<ReferrerReferrals />} />
                  <Route path="payouts" element={<ReferrerPayouts />} />
                  <Route path="agreement" element={<ReferrerAgreement />} />
                </Route>

                {/* Partner self-service portal */}
                <Route path="/partner" element={<PartnerPortalLayout />}>
                  <Route index element={<PartnerDashboard />} />
                  <Route path="members" element={<PartnerMembers />} />
                  <Route path="students" element={<PartnerStudents />} />
                  <Route path="support" element={<PartnerSupport />} />
                </Route>

                <Route path="/partners/:slug" element={<PublicPartner />} />

                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
  </ErrorBoundary>
);

export default App;
