import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Helmet } from "react-helmet-async";

const Conditions = () => (
  <>
    <Helmet>
      <title>Terms & Conditions | EventQuo</title>
      <meta name="description" content="EventQuo terms and conditions of use." />
    </Helmet>
    <Navbar />
    <main className="pt-24 pb-16 min-h-screen bg-background">
      <div className="container mx-auto px-6 max-w-3xl prose prose-neutral dark:prose-invert">
        <h1 className="text-3xl font-serif font-bold text-foreground mb-8">Terms &amp; Conditions</h1>
        <p className="text-muted-foreground text-sm mb-6">Last updated: March 5, 2026</p>

        <h2>1. Acceptance of Terms</h2>
        <p>By accessing or using EventQuo ("the Platform"), you agree to be bound by these Terms and Conditions. If you do not agree, you may not use the Platform.</p>

        <h2>2. Description of Service</h2>
        <p>EventQuo provides event planning and management software, including client portals, vendor management, itinerary building, invoicing, and related tools for event professionals.</p>

        <h2>3. Account Registration</h2>
        <p>You must provide accurate and complete information when creating an account. You are responsible for maintaining the confidentiality of your credentials and for all activities under your account.</p>

        <h2>4. Subscription & Billing</h2>
        <p>Paid plans are billed on a recurring basis. You authorize us to charge your payment method for all fees incurred. Cancellations take effect at the end of the current billing period. Refunds are issued at our discretion.</p>

        <h2>5. Pricing Changes</h2>
        <p>EventQuo reserves the right to change package prices at any time without prior notice. Subscription fees are not locked in at any rate unless explicitly granted in writing by EventQuo. Continued use of the Platform after a price change constitutes acceptance of the new pricing. We will make reasonable efforts to notify you of significant pricing changes in advance.</p>

        <h2>6. Acceptable Use</h2>
        <p>You agree not to use the Platform for any unlawful purpose, to upload malicious content, to attempt unauthorized access, or to interfere with the operation of the service.</p>

        <h2>7. Intellectual Property</h2>
        <p>All content, trademarks, and technology on the Platform are owned by EventQuo or its licensors. You retain ownership of data you upload but grant us a limited license to use it to provide the services.</p>

        <h2>8. Data & Privacy</h2>
        <p>Your use of the Platform is also governed by our <a href="/privacy" className="text-accent hover:underline">Privacy Policy</a>. By using the Platform, you consent to the collection and use of your data as described therein.</p>

        <h2>9. Limitation of Liability</h2>
        <p>To the maximum extent permitted by law, EventQuo shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the Platform. Our total liability shall not exceed the fees paid by you in the preceding 12 months.</p>

        <h2>10. Indemnification</h2>
        <p>You agree to indemnify and hold harmless EventQuo, its officers, employees, and affiliates from any claims, damages, or expenses arising from your use of the Platform or violation of these Terms.</p>

        <h2>11. Termination</h2>
        <p>We may suspend or terminate your account at any time for violation of these Terms or for any other reason at our sole discretion, with or without notice.</p>

        <h2>12. Modifications</h2>
        <p>We reserve the right to modify these Terms at any time. Continued use of the Platform after changes constitutes acceptance of the updated Terms.</p>

        <h2>13. Governing Law</h2>
        <p>These Terms are governed by the laws of British Columbia, Canada. Any disputes shall be resolved in the courts of British Columbia.</p>

        <h2>14. Contact</h2>
        <p>For questions regarding these Terms, contact us at <a href="mailto:hello@eventquo.com" className="text-accent hover:underline">hello@eventquo.com</a>.</p>
      </div>
    </main>
    <Footer />
  </>
);

export default Conditions;
