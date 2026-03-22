import { useEffect, useState } from "react";
import { User } from "lucide-react";

interface GravatarAvatarProps {
  email: string | null;
  name: string;
  size?: number;
  className?: string;
  /** Custom background color for the initials fallback (hex). Overrides the default primary/10. */
  fallbackColor?: string;
}

const md5Hash = async (str: string): Promise<string> => {
  const msgBuffer = new TextEncoder().encode(str.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
};

const GravatarAvatar = ({ email, name, size = 48, className = "", fallbackColor }: GravatarAvatarProps) => {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!email) return;
    setFailed(false);
    md5Hash(email).then((h) => {
      setImgSrc(`https://www.gravatar.com/avatar/${h}?s=${size * 2}&d=404`);
    });
  }, [email, size]);

  const initials = name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .join("")
    .toUpperCase()
    .slice(0, 2);

  if (!email || failed || !imgSrc) {
    return (
      <div
        className={`flex items-center justify-center shrink-0 ${fallbackColor ? "" : "bg-primary/10"} ${className}`}
        style={{
          width: size,
          height: size,
          ...(fallbackColor ? { backgroundColor: fallbackColor } : {}),
          borderRadius: className.includes("rounded-full") ? "9999px" : "0.75rem",
        }}
      >
        {initials ? (
          <span
            className={fallbackColor ? "font-semibold" : "text-primary font-semibold"}
            style={{ fontSize: size * 0.35, ...(fallbackColor ? { color: "white" } : {}) }}
          >
            {initials}
          </span>
        ) : (
          <User className="w-6 h-6 text-primary" />
        )}
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={name}
      className={`object-cover shrink-0 ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: className.includes("rounded-full") ? "9999px" : "0.75rem",
      }}
      onError={() => setFailed(true)}
    />
  );
};

export default GravatarAvatar;
