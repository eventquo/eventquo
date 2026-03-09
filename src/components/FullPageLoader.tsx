import logoMark from "@/assets/logo-mark-white.png";

const FullPageLoader = ({ dark = false }: { dark?: boolean }) => (
  <div className={`min-h-screen flex items-center justify-center ${dark ? "bg-[hsl(220,15%,10%)]" : "bg-background"}`}>
    <div className="relative w-16 h-16">
      {/* Spinning ring */}
      <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary border-r-primary/40 animate-spin" />
      {/* Logo mark centered */}
      <div className="absolute inset-0 flex items-center justify-center">
        <img src={logoMark} alt="" className="w-8 h-8 rounded-full object-contain" />
      </div>
    </div>
  </div>
);

export default FullPageLoader;
