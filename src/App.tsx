import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/hooks/useAuth";
import Index from "./pages/Index";
import Services from "./pages/Services";
import Contact from "./pages/Contact";
import About from "./pages/About";
import ThankYou from "./pages/ThankYou";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import ClientTrips from "./pages/ClientTrips";
import ClientTripDetail from "./pages/ClientTripDetail";
import AdminLayout from "./components/admin/AdminLayout";
import AdminClients from "./pages/admin/AdminClients";
import AdminClientDetail from "./pages/admin/AdminClientDetail";
import AdminTrips from "./pages/admin/AdminTrips";
import AdminTripDetail from "./pages/admin/AdminTripDetail";
import AdminVendors from "./pages/admin/AdminVendors";
import AdminVendorDetail from "./pages/admin/AdminVendorDetail";
import AdminPayments from "./pages/admin/AdminPayments";
import AdminMessages from "./pages/admin/AdminMessages";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProfile from "./pages/admin/AdminProfile";
import ChatBubble from "./components/chat/ChatBubble";
import LeadCapturePopup from "./components/LeadCapturePopup";
import NotFound from "./pages/NotFound";
import { usePageTracker } from "./hooks/usePageTracker";

const queryClient = new QueryClient();

const PageTracker = () => { usePageTracker(); return null; };

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <PageTracker />
            <Routes>
              {/* Public pages */}
              <Route path="/" element={<Index />} />
              <Route path="/services" element={<Services />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/thank-you" element={<ThankYou />} />
              <Route path="/auth" element={<Auth />} />

              {/* Dashboard redirect */}
              <Route path="/dashboard" element={<Dashboard />} />

              {/* Client portal */}
              <Route path="/my-trips" element={<ClientTrips />} />
              <Route path="/my-trips/:tripId" element={<ClientTripDetail />} />

              {/* Admin CRM */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="clients" element={<AdminClients />} />
                <Route path="clients/:clientId" element={<AdminClientDetail />} />
                <Route path="trips" element={<AdminTrips />} />
                <Route path="trips/:tripId" element={<AdminTripDetail />} />
                <Route path="vendors" element={<AdminVendors />} />
                <Route path="vendors/:vendorId" element={<AdminVendorDetail />} />
                <Route path="payments" element={<AdminPayments />} />
                <Route path="messages" element={<AdminMessages />} />
                <Route path="profile" element={<AdminProfile />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
            <ChatBubble />
            <LeadCapturePopup />
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
