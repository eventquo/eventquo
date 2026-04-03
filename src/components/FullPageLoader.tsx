import logoWhite from "@/assets/logo-white-transparent.png";

const FullPageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#13191A]">
    <img
      src={logoWhite}
      alt="EventQuo"
      className="w-32 h-auto object-contain opacity-90"
    />
  </div>
);

export default FullPageLoader;
