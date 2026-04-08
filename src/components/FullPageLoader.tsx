import monogram from "@/assets/eq-monogram-white.png";

interface FullPageLoaderProps {
  fullScreen?: boolean;
}

const FullPageLoader = ({ fullScreen = false }: FullPageLoaderProps) => (
  <div className={`flex items-center justify-center bg-[#13191A] ${fullScreen ? "min-h-screen" : "min-h-[60vh]"}`}>
    <img
      src={monogram}
      alt="EventQuo"
      className="w-20 h-auto object-contain opacity-90 animate-pulse"
    />
  </div>
);

export default FullPageLoader;
