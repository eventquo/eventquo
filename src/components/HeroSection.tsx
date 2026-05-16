import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, ShieldCheck, Sparkles, TrendingUp, CalendarCheck, Users } from "lucide-react";
import { ROUTES } from "@/lib/routes";
import heroPerson1 from "@/assets/hero-person-1.png";
import heroPerson2 from "@/assets/hero-person-2.png";

const HeroSection = () => {
  return (
    <section className="relative min-h-screen flex items-center overflow-hidden bg-primary pt-24 pb-16 md:pt-28 md:pb-24">
      {/* Base gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-navy-dark via-primary to-navy-light" />

      {/* Violet → magenta gradient orbs (matches in-app vibrant palette) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-32 -left-32 w-[40rem] h-[40rem] rounded-full blur-[140px] opacity-50"
          style={{ background: "radial-gradient(circle, hsl(var(--vibrant-1) / 0.55), transparent 70%)" }}
        />
        <div
          className="absolute top-1/3 -right-40 w-[44rem] h-[44rem] rounded-full blur-[140px] opacity-45"
          style={{ background: "radial-gradient(circle, hsl(var(--vibrant-2) / 0.5), transparent 70%)" }}
        />
        <div
          className="absolute bottom-0 left-1/3 w-[36rem] h-[36rem] rounded-full blur-[120px] opacity-30"
          style={{ background: "radial-gradient(circle, hsl(var(--vibrant-3) / 0.35), transparent 70%)" }}
        />
        {/* Subtle grid pattern */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "linear-gradient(hsl(0 0% 100%) 1px, transparent 1px), linear-gradient(90deg, hsl(0 0% 100%) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      </div>

      <div className="relative z-10 container mx-auto px-6">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* LEFT — copy + CTAs */}
          <div className="lg:col-span-7 text-center lg:text-left">
            <motion.div
              className="inline-flex items-center gap-2 mb-6 px-3.5 py-1.5 rounded-full border backdrop-blur-md"
              style={{
                background: "linear-gradient(135deg, hsl(var(--vibrant-1) / 0.18), hsl(var(--vibrant-2) / 0.18))",
                borderColor: "hsl(var(--vibrant-1) / 0.35)",
              }}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <Sparkles className="w-3.5 h-3.5 text-cream" />
              <span className="text-[11px] font-sans font-semibold tracking-widest uppercase text-cream">
                The All-In-One CRM for Event Pros
              </span>
            </motion.div>

            <motion.h1
              className="text-4xl md:text-6xl lg:text-[4.25rem] font-serif font-light text-cream tracking-tight leading-[1.05]"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.15 }}
            >
              Run Every Event Like{" "}
              <span
                className="italic bg-clip-text text-transparent"
                style={{
                  backgroundImage:
                    "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 60%, hsl(var(--vibrant-3)) 100%)",
                }}
              >
                Your Best One.
              </span>
            </motion.h1>

            <motion.p
              className="mt-6 text-cream/75 font-sans text-base md:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.35 }}
            >
              The CRM built for event planners and vendors. Clients, bookings, payments, vendors, and AI — all in one beautifully designed workspace.
            </motion.p>

            <motion.div
              className="mt-8 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.5 }}
            >
              <Link
                to={ROUTES.demo}
                className="px-9 py-4 text-action-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-md transition-all duration-200 shadow-lg shadow-[hsl(var(--vibrant-1)/0.4)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.5)] hover:-translate-y-0.5 flex items-center justify-center gap-2"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--action)) 50%, hsl(var(--vibrant-2)) 100%)",
                }}
              >
                Book Your Demo <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/auth?tab=signup"
                className="px-9 py-4 border border-cream/25 bg-cream/5 backdrop-blur-md text-cream font-sans font-semibold text-sm tracking-widest uppercase rounded-md hover:bg-cream/10 hover:border-cream/40 transition-colors"
              >
                Start Free Trial
              </Link>
            </motion.div>

            <motion.div
              className="mt-6 flex items-center gap-2 justify-center lg:justify-start text-cream/60 font-sans text-xs"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.65 }}
            >
              <ShieldCheck className="w-4 h-4" style={{ color: "hsl(var(--vibrant-1))" }} />
              <span>14-day free trial · No credit card required</span>
            </motion.div>
          </div>

          {/* RIGHT — SaaS visual: app card + cutout people */}
          <motion.div
            className="lg:col-span-5 relative h-[340px] sm:h-[460px] md:h-[540px] lg:h-[600px] mt-4 lg:mt-0"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.4 }}
          >
            {/* Halo behind composition */}
            <div
              className="absolute inset-0 rounded-[2rem] blur-3xl opacity-60"
              style={{
                background:
                  "radial-gradient(circle at 50% 50%, hsl(var(--vibrant-1) / 0.5), hsl(var(--vibrant-2) / 0.35) 50%, transparent 75%)",
              }}
            />

            {/* Cutout person — woman (back) */}
            <motion.img
              src={heroPerson1}
              alt="Event planner using EventQuo"
              width={1024}
              height={1024}
              className="absolute bottom-0 left-0 md:left-4 w-[48%] sm:w-[58%] max-w-[320px] h-auto object-contain drop-shadow-[0_25px_40px_rgba(0,0,0,0.45)]"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.6 }}
            />

            {/* Cutout person — man (front-right) */}
            <motion.img
              src={heroPerson2}
              alt="Wedding planner managing events on mobile"
              width={1024}
              height={1024}
              className="absolute bottom-0 right-0 md:-right-4 w-[48%] sm:w-[55%] max-w-[300px] h-auto object-contain drop-shadow-[0_25px_40px_rgba(0,0,0,0.5)] z-10"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.75 }}
            />

            {/* Floating stat card — top left */}
            <motion.div
              className="absolute top-2 left-0 md:left-2 z-20 bg-cream/95 backdrop-blur-xl rounded-xl px-3 py-2 sm:px-4 sm:py-3 shadow-2xl border border-white/40 flex items-center gap-2 sm:gap-3"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.9 }}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white"
                style={{
                  background: "linear-gradient(135deg, hsl(var(--vibrant-1)), hsl(var(--vibrant-2)))",
                }}
              >
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] font-sans uppercase tracking-wider text-foreground/60">Revenue</p>
                <p className="text-sm font-serif font-semibold text-foreground">$148,290</p>
              </div>
            </motion.div>

            {/* Floating stat card — top right */}
            <motion.div
              className="hidden sm:flex absolute top-16 right-0 md:-right-2 z-20 bg-cream/95 backdrop-blur-xl rounded-xl px-4 py-3 shadow-2xl border border-white/40 items-center gap-3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 1.05 }}
            >
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center text-white"
                style={{
                  background: "linear-gradient(135deg, hsl(var(--vibrant-2)), hsl(var(--vibrant-3)))",
                }}
              >
                <CalendarCheck className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] font-sans uppercase tracking-wider text-foreground/60">Events Booked</p>
                <p className="text-sm font-serif font-semibold text-foreground">42 this month</p>
              </div>
            </motion.div>

            {/* Floating contact card — middle right */}
            <motion.div
              className="absolute top-1/3 sm:top-1/2 -translate-y-1/2 right-1 md:-right-6 z-20 bg-cream/95 backdrop-blur-xl rounded-xl px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-2xl border border-white/40 flex items-center gap-2 sm:gap-2.5"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, delay: 1.2 }}
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold font-sans"
                style={{
                  background: "linear-gradient(135deg, hsl(var(--vibrant-1)), hsl(var(--vibrant-2)))",
                }}
              >
                AL
              </div>
              <div className="text-left">
                <p className="text-xs font-sans font-semibold text-foreground leading-tight">Ava & Liam</p>
                <p className="text-[10px] font-sans text-foreground/60">Contract signed ✓</p>
              </div>
            </motion.div>

            {/* Floating mini-card — bottom */}
            <motion.div
              className="hidden sm:flex absolute bottom-6 left-2 md:left-0 z-20 bg-cream/95 backdrop-blur-xl rounded-xl px-3.5 py-2.5 shadow-2xl border border-white/40 items-center gap-2.5"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 1.35 }}
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                style={{
                  background: "linear-gradient(135deg, hsl(var(--vibrant-3)), hsl(var(--vibrant-2)))",
                }}
              >
                <Users className="w-4 h-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] font-sans uppercase tracking-wider text-foreground/60">New leads</p>
                <p className="text-sm font-serif font-semibold text-foreground">+18 today</p>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
