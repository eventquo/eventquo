import { Helmet } from "react-helmet-async";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";

const Contact = () => {
  return (
    <>
      <Helmet>
        <title>Contact Us | The Itinerary Assistant</title>
        <meta
          name="description"
          content="Get in touch with The Itinerary Assistant to start planning your custom Okanagan vacation. We'd love to hear from you."
        />
        <link rel="canonical" href="https://theitineraryassistant.com/contact" />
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
