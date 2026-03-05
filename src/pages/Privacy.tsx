import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Helmet } from "react-helmet-async";

const Privacy = () => (
  <>
    <Helmet>
      <title>Privacy Policy | EventQuo</title>
      <meta name="description" content="EventQuo privacy policy – how we collect, use, and protect your data." />
    </Helmet>
    <Navbar />
    <main className="pt-24 pb-16 min-h-screen bg-background">
      <div className="container mx-auto px-6 max-w-3xl prose prose-neutral dark:prose-invert">
        <h1 className="text-3xl font-serif font-bold text-foreground mb-8">Privacy Policy</h1>
        <p className="text-muted-foreground text-sm mb-6">Last updated: March 5, 2026</p>

        <h2>1. Information We Collect</h2>
        <p>We collect information you provide directly, such as your name, email address, company name, and payment details when you create an account or use our services. We also collect usage data automatically, including IP addresses, browser type, pages visited, and interaction patterns.</p>

        <h2>2. How We Use Your Information</h2>
        <p>We use your information to provide, maintain, and improve our services; process transactions; send communications related to your account; and comply with legal obligations.</p>

        <h2>3. Data Sharing</h2>
        <p>We do not sell your personal information. We may share data with trusted third-party service providers who assist in operating our platform (e.g., payment processors, hosting providers) under strict confidentiality agreements.</p>

        <h2>4. Data Security</h2>
        <p>We implement industry-standard security measures including encryption, secure servers, and access controls to protect your personal information. However, no method of transmission over the internet is 100% secure.</p>

        <h2>5. Cookies</h2>
        <p>We use cookies and similar tracking technologies to enhance your experience, analyze usage, and assist in our marketing efforts. You can manage cookie preferences through your browser settings.</p>

        <h2>6. Data Retention</h2>
        <p>We retain your personal data for as long as your account is active or as needed to provide services. You may request deletion of your data at any time by contacting us.</p>

        <h2>7. Your Rights</h2>
        <p>You have the right to access, correct, or delete your personal data. You may also opt out of marketing communications at any time. To exercise these rights, contact us at the email below.</p>

        <h2>8. Children's Privacy</h2>
        <p>Our services are not directed to individuals under 18. We do not knowingly collect personal information from children.</p>

        <h2>9. Changes to This Policy</h2>
        <p>We may update this policy from time to time. We will notify you of material changes by posting the updated policy on our website.</p>

        <h2>10. Contact Us</h2>
        <p>If you have questions about this Privacy Policy, please contact us at <a href="mailto:hello@eventquo.com" className="text-accent hover:underline">hello@eventquo.com</a>.</p>
      </div>
    </main>
    <Footer />
  </>
);

export default Privacy;
