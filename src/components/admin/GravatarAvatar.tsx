import { useState } from "react";
import { User } from "lucide-react";

interface GravatarAvatarProps {
  email: string | null;
  name: string;
  size?: number;
  className?: string;
}

const md5 = async (str: string): Promise<string> => {
  const msgBuffer = new TextEncoder().encode(str.trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest("MD5", msgBuffer).catch(() => null);
  if (!hashBuffer) {
    // Fallback: simple hash for browsers that don't support MD5 in SubtleCrypto
    // Use SHA-256 instead and truncate
    const sha = await crypto.subtle.digest("SHA-256", msgBuffer);
    return Array.from(new Uint8Array(sha)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  }
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
};

const GravatarAvatar = ({ email, name, size = 48, className = "" }: GravatarAvatarProps) => {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Generate gravatar URL
  useState(() => {
    if (!email) return;
    const hash = email.trim().toLowerCase();
    // Use simple gravatar URL with d=404 to detect missing
    const url = `https://www.gravatar.com/avatar/${encodeURIComponent(hash)}?s=${size * 2}&d=404`;
    // We need to compute the hash properly
    md5(email).then((h) => {
      setImgSrc(`https://www.gravatar.com/avatar/${h}?s=${size * 2}&d=404`);
    });
  });

  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  if (!email || failed || !imgSrc) {
    return (
      <div
        className={`rounded-xl bg-primary/10 flex items-center justify-center ${className}`}
        style={{ width: size, height: size }}
      >
        <span className="text-primary font-semibold" style={{ fontSize: size * 0.35 }}>
          {initials || <User className="w-6 h-6 text-primary" />}
        </span>
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={name}
      className={`rounded-xl object-cover ${className}`}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
};

export default GravatarAvatar;
