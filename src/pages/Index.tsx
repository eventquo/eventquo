import { Helmet } from "react-helmet-async";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import ValueProposition from "@/components/ValueProposition";
import FeaturedService from "@/components/FeaturedService";
import HomepageLeadCapture from "@/components/HomepageLeadCapture";
import ContactForm from "@/components/ContactForm";
import Footer from "@/components/Footer";

const Index = () => {
  return (
    <>
      <Helmet>
        <title>The Itinerary Assistant | Custom Okanagan Vacation Planning</title>
        <meta
          name="description"
          content="Planning a vacation in the Okanagan? Our bespoke travel concierge creates custom itineraries so you can enjoy a stress-free Okanagan escape. Locally curated, expertly planned."
        />
        <meta
          name="keywords"
          content="Planning a vacation in the Okanagan, Okanagan travel concierge, Okanagan custom itineraries, stress-free Okanagan vacation planning"
        />
        <link rel="canonical" href="https://theitineraryassistant.com" />
      </Helmet>

      <Navbar />
      <main>
        <HeroSection />
        <ValueProposition />
        <HomepageLeadCapture />
        <FeaturedService />
        <ContactForm />
      </main>
      <Footer />
    </>
  );
};

export default Index;
