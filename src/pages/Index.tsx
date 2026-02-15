import { useRef } from "react";
import { Helmet } from "react-helmet-async";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import ValueProposition from "@/components/ValueProposition";
import FeaturedService from "@/components/FeaturedService";
import Footer from "@/components/Footer";
import LeadCapturePopup from "@/components/LeadCapturePopup";
import StickyBanner from "@/components/StickyBanner";

const Index = () => {
  const popupRef = useRef<{ open: () => void }>(null);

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

      <StickyBanner onSubscribeClick={() => {
        sessionStorage.removeItem("lead-popup-dismissed");
        window.location.reload();
      }} />
      <Navbar />
      <main>
        <HeroSection />
        <ValueProposition />
        <FeaturedService />
      </main>
      <Footer />
      <LeadCapturePopup />
    </>
  );
};

export default Index;
