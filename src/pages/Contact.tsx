import { Helmet } from "react-helmet-async";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";

const Contact = () => {
  return (
    <>
      <Helmet>
        <title>Contact Us | EventQuo</title>
        <meta
          name="description"
          content="Get in touch with EventQuo — the all-in-one CRM for event and wedding planners. We'd love to learn about your business."
        />
        <link rel="canonical" href="https://eventquo.lovable.app/contact" />
      </Helmet>

      <Navbar />

      <main className="pt-28 bg-cream">
        <ContactForm />
      </main>

      <Footer />
    </>
  );
};

export default Contact;
