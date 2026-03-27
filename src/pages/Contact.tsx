import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";

const Contact = () => {
  return (
    <>
      <SEO
        title="Contact Us | EventQuo"
        description="Get in touch with EventQuo — the all-in-one CRM for event and wedding planners. We'd love to learn about your business."
        path="/contact-eventquo"
      />

      <Navbar />

      <main className="pt-28 bg-cream">
        <ContactForm />
      </main>

      <Footer />
    </>
  );
};

export default Contact;
