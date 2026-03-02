import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { MapPin, Wine, Camera, Heart, Star, Compass } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import aboutHero from "@/assets/about-okanagan.jpg";
import heroOkanagan from "@/assets/hero-okanagan.jpg";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.15 },
  }),
};

const pillars = [
  {
    icon: MapPin,
    title: "Local Since 2005",
    description:
      "We've called the Okanagan home for nearly two decades. Every hidden gem, seasonal event, and off-the-beaten-path experience — we know it because we live it.",
  },
  {
    icon: Camera,
    title: "Roots in Tourism",
    description:
      "Our journey began behind the lens as a local photographer, capturing the beauty of this valley and building deep connections with the people and places that make it unforgettable.",
  },
  {
    icon: Wine,
    title: "Insider Connections",
    description:
      "From exclusive wine club access to preferred relationships with top tour operators, restaurants, and accommodation providers — our network is your advantage.",
  },
];

const values = [
  {
    icon: Heart,
    title: "Passion-Driven Planning",
    description:
      "Every itinerary we create reflects our genuine love for this region. We don't just plan trips — we craft the kind of vacation we'd want to experience ourselves.",
  },
  {
    icon: Star,
    title: "Curated, Not Cookie-Cutter",
    description:
      "No two guests are the same, so no two itineraries should be either. We tailor every detail to your tastes, pace, and sense of adventure.",
  },
  {
    icon: Compass,
    title: "Stress-Free from Start to Finish",
    description:
      "From the moment you reach out until the last sunset of your event, we handle the logistics so you can focus on making memories.",
  },
];

const About = () => {
  return (
    <>
      <Helmet>
        <title>About Us | The Itinerary Assistant</title>
        <meta
          name="description"
          content="Learn why The Itinerary Assistant is the Okanagan's trusted vacation planning concierge — locally rooted since 2005 with deep connections to the region's best experiences."
        />
        <link rel="canonical" href="https://theitineraryassistant.com/about" />
      </Helmet>

      <Navbar />

      {/* Hero */}
      <section className="relative min-h-[60vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={aboutHero}
            alt="Okanagan Valley vineyards and lake"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-navy-dark/70" />
        </div>
        <div className="relative z-10 container mx-auto px-6 text-center py-32">
          <motion.p
            className="text-gold font-sans text-xs tracking-[0.3em] uppercase mb-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
          >
            Our Story
          </motion.p>
          <motion.h1
            className="text-4xl md:text-6xl font-serif font-light text-cream tracking-wide leading-tight max-w-3xl mx-auto"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            Born & Raised in the{" "}
            <span className="text-gold italic">Okanagan</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-gold-light/80 font-sans text-lg tracking-wide max-w-xl mx-auto"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.5 }}
          >
            Nearly two decades of local expertise, dedicated to creating your perfect escape.
          </motion.p>
        </div>
      </section>

      <main>
        {/* Intro Section */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-4xl">
            <motion.div
              className="text-center"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-50px" }}
              custom={0}
              variants={fadeUp}
            >
              <div className="w-16 h-px bg-gold/40 mx-auto mb-8" />
              <p className="text-foreground/80 font-sans text-lg md:text-xl leading-relaxed">
                We didn't start as travel planners — we started as people who fell completely in love
                with the Okanagan. Since making this valley our home in{" "}
                <span className="text-gold font-semibold">2005</span>, we've explored every corner,
                tasted at nearly every winery, and built relationships with the passionate locals who
                make this place extraordinary.
              </p>
              <p className="mt-6 text-foreground/80 font-sans text-lg md:text-xl leading-relaxed">
                Our background in the tourism industry — from professional photography to wine club
                memberships and deep vendor partnerships — means we don't just recommend
                experiences. We <em className="text-gold italic font-serif text-2xl">know</em> them.
                We know the chef who sources from the farm next door, the hidden beach the locals
                keep to themselves, and the vineyard that stays open late for private tastings.
              </p>
            </motion.div>
          </div>
        </section>

        {/* What Sets Us Apart */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-16"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-gold font-sans text-xs tracking-[0.3em] uppercase mb-3">
                What Sets Us Apart
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Decades of Local Knowledge
              </h2>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {pillars.map((pillar, i) => (
                <motion.div
                  key={pillar.title}
                  className="bg-background rounded-sm p-8 text-center border border-border"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
                >
                  <div className="w-12 h-12 mx-auto mb-5 rounded-full bg-gold/10 flex items-center justify-center">
                    <pillar.icon className="w-5 h-5 text-gold" />
                  </div>
                  <h3 className="font-serif text-xl text-foreground mb-3">{pillar.title}</h3>
                  <p className="font-sans text-sm text-muted-foreground leading-relaxed">
                    {pillar.description}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Image break */}
        <section className="relative h-72 md:h-96 overflow-hidden">
          <img
            src={heroOkanagan}
            alt="Okanagan scenery"
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-navy-dark/50" />
          <div className="absolute inset-0 flex items-center justify-center">
            <motion.blockquote
              className="text-cream font-serif text-2xl md:text-4xl italic text-center max-w-3xl px-6"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1 }}
            >
              "We don't just plan vacations — we share the place we love most."
            </motion.blockquote>
          </div>
        </section>

        {/* Our Values */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-16"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-gold font-sans text-xs tracking-[0.3em] uppercase mb-3">
                Our Approach
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                How We Create Your Perfect Trip
              </h2>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {values.map((value, i) => (
                <motion.div
                  key={value.title}
                  className="text-center"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
                >
                  <div className="w-12 h-12 mx-auto mb-5 rounded-full bg-gold/10 flex items-center justify-center">
                    <value.icon className="w-5 h-5 text-gold" />
                  </div>
                  <h3 className="font-serif text-xl text-foreground mb-3">{value.title}</h3>
                  <p className="font-sans text-sm text-muted-foreground leading-relaxed">
                    {value.description}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 bg-primary text-center">
          <div className="container mx-auto px-6">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <h2 className="text-3xl md:text-4xl font-serif font-light text-cream mb-4">
                Ready for Your Okanagan Adventure?
              </h2>
              <p className="text-gold-light/70 font-sans tracking-wide max-w-xl mx-auto mb-8">
                Let us turn our local expertise into your unforgettable vacation.
              </p>
              <Link
                to="/services"
                className="inline-block px-10 py-4 bg-gold text-navy-dark font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-gold-light transition-colors"
              >
                Start Planning
              </Link>
            </motion.div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default About;
