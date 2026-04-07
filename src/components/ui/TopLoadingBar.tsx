import { useEffect, useState } from "react";

const TopLoadingBar = () => {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    // Quick initial jump
    const t1 = setTimeout(() => setWidth(30), 50);
    const t2 = setTimeout(() => setWidth(60), 300);
    const t3 = setTimeout(() => setWidth(80), 600);
    const t4 = setTimeout(() => setWidth(90), 1200);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4); };
  }, []);

  return (
    <div className="fixed top-0 left-0 right-0 z-[9999] h-[3px]">
      <div
        className="h-full transition-all duration-500 ease-out rounded-r-full"
        style={{ background: "linear-gradient(90deg, hsl(var(--navy)), hsl(var(--gold-dark)), hsl(var(--gold)), hsl(var(--gold-light)))" }}
        style={{ width: `${width}%` }}
      />
    </div>
  );
};

export default TopLoadingBar;
