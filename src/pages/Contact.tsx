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
          content="Get in touch with EventQuo to start planning your custom event. We'd love to hear from you."
        />
        <link rel="canonical" href="https://eventquo.lovable.app/contact" />
      </Helmet>

      <Navbar />

      <main className="pt-28">
        <ContactForm />
      </main>

      <Footer />
    </>
  );
};

export default Contact;
