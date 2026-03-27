import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { Calendar, Clock, Video, CheckCircle2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const benefits = [
  "See the full platform in action",
  "Get answers to your specific questions",
  "Learn how EventQuo fits your workflow",
  "No commitment — completely free",
];

const BookDemo = () => {
  return (
    <>
      <Helmet>
        <title>Book Your Demo | EventQuo</title>
        <meta
          name="description"
          content="Schedule a free one-on-one demo of EventQuo. See how the CRM built for event planners can streamline your business."
        />
      </Helmet>

      <Navbar />

      <main className="pt-24 pb-16 bg-background min-h-screen">
        <div className="container mx-auto px-6">
          {/* Header */}
          <motion.div
            className="text-center mb-12"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent/10 text-accent text-xs font-sans font-bold tracking-widest uppercase mb-4">
              <Video className="w-3.5 h-3.5" />
              Free One-on-One Demo
            </span>
            <h1 className="text-3xl md:text-5xl font-serif font-medium text-foreground mb-4">
              See EventQuo in Action
            </h1>
            <p className="text-muted-foreground font-sans text-lg max-w-2xl mx-auto">
              Book a personalized walkthrough with our team. We'll show you exactly how EventQuo can simplify your event planning business.
            </p>
          </motion.div>

          <div className="grid lg:grid-cols-5 gap-10 max-w-6xl mx-auto items-start">
            {/* Left — Benefits */}
            <motion.div
              className="lg:col-span-2 space-y-6"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
            >
              <h2 className="text-xl font-serif font-medium text-foreground">
                What to Expect
              </h2>
              <ul className="space-y-4">
                {benefits.map((b) => (
                  <li key={b} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                    <span className="text-foreground font-sans text-sm">{b}</span>
                  </li>
                ))}
              </ul>

              <div className="flex items-center gap-6 pt-4">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="w-4 h-4" />
                  <span className="text-sm font-sans">30 min</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Video className="w-4 h-4" />
                  <span className="text-sm font-sans">Google Meet</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="w-4 h-4" />
                  <span className="text-sm font-sans">Pick your time</span>
                </div>
              </div>
            </motion.div>

            {/* Right — Calendar Embed */}
            <motion.div
              className="lg:col-span-3 bg-card border border-border rounded-2xl overflow-hidden shadow-lg"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
            >
              <iframe
                src="https://calendar.google.com/calendar/appointments/schedules/AcZssZ2s24dkKkDx0u_F8rr_XuoUnzdbCibkNmyYdi0U0mcV98t4seIVjj6oIEzYfspNHfXhhXR--iFi?gv=true"
                style={{ border: 0 }}
                width="100%"
                height="660"
                title="Book a demo with EventQuo"
              />
            </motion.div>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
};

export default BookDemo;
