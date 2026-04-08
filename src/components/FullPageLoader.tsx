import monogram from "@/assets/eq-monogram-white.png";

const FullPageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#13191A]">
    <img
      src={monogram}
      alt="EventQuo"
      className="w-20 h-auto object-contain opacity-90 animate-pulse"
    />
  </div>
);

export default FullPageLoader;
