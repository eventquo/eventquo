import splashScreen from "@/assets/splash-screen.png";

const FullPageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#13191A]">
    <img
      src={splashScreen}
      alt="EventQuo"
      className="max-w-[260px] w-[60%] h-auto object-contain"
    />
  </div>
);

export default FullPageLoader;
