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

        <section className="py-16 px-4">
          <div className="max-w-2xl mx-auto">
            <iframe
              src="https://wbidlizbdvoqneagxddb.supabase.co/functions/v1/submit-form?form_id=b0f08ecf-7026-4650-8c1f-ca6ea9d72ae2&embed=1"
              style={{ width: "100%", minHeight: 500, border: "none" }}
              title="Send us a Message"
            />
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default Contact;
