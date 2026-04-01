import monogram from "@/assets/eq-monogram.jpg";

const FullPageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#13191A]">
    <div className="relative w-20 h-20">
      {/* Spinning ring */}
      <div className="absolute inset-0 rounded-full border-[3px] border-muted/20 border-t-primary animate-spin" />
      {/* Logo cropped into circle */}
      <div className="absolute inset-[6px] rounded-full overflow-hidden">
        <img src={monogram} alt="" className="w-full h-full object-cover" />
      </div>
    </div>
  </div>
);

export default FullPageLoader;
