import { useEffect, useState } from "react";
import { User } from "lucide-react";

interface GravatarAvatarProps {
  email: string | null;
  name: string;
  size?: number;
  className?: string;
  /** Custom background color for the initials fallback (hex). Overrides the default primary/10. */
  fallbackColor?: string;
  /** Optional border/stroke color (hex) applied around the avatar (image or initials). */
  strokeColor?: string;
  /** Stroke width in pixels. Defaults to 2. */
  strokeWidth?: number;
}

const md5 = (str: string): string => {
  // Minimal MD5 implementation for Gravatar hashing
  const input = str.trim().toLowerCase();
  const k = new Uint32Array(64);
  const s = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  for (let i = 0; i < 64; i++) k[i] = Math.floor(2**32 * Math.abs(Math.sin(i + 1))) >>> 0;
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    if (c < 128) bytes.push(c);
    else if (c < 2048) { bytes.push(192 | (c >> 6)); bytes.push(128 | (c & 63)); }
    else { bytes.push(224 | (c >> 12)); bytes.push(128 | ((c >> 6) & 63)); bytes.push(128 | (c & 63)); }
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 4; i++) bytes.push((bitLen >>> (i * 8)) & 0xff);
  for (let i = 0; i < 4; i++) bytes.push(0);
  let a0 = 0x67452301 >>> 0, b0 = 0xefcdab89 >>> 0, c0 = 0x98badcfe >>> 0, d0 = 0x10325476 >>> 0;
  const lrot = (x: number, n: number) => ((x << n) | (x >>> (32 - n))) >>> 0;
  for (let off = 0; off < bytes.length; off += 64) {
    const m = new Uint32Array(16);
    for (let j = 0; j < 16; j++) m[j] = (bytes[off+j*4]) | (bytes[off+j*4+1]<<8) | (bytes[off+j*4+2]<<16) | (bytes[off+j*4+3]<<24);
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5*i+1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3*i+5) % 16; }
      else { f = c ^ (b | ~d); g = (7*i) % 16; }
      f = (f + a + k[i] + m[g]) >>> 0;
      a = d; d = c; c = b; b = (b + lrot(f, s[i])) >>> 0;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  let hex = "";
  for (const v of [a0, b0, c0, d0]) for (let i = 0; i < 4; i++) hex += ((v >>> (i*8)) & 0xff).toString(16).padStart(2, "0");
  return hex;
};

const GravatarAvatar = ({ email, name, size = 48, className = "", fallbackColor, strokeColor, strokeWidth = 2 }: GravatarAvatarProps) => {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  useEffect(() => {
    setLoadedSrc(null);
    if (!email) return;
    const h = md5(email);
    const url = `https://www.gravatar.com/avatar/${h}?s=${size * 2}&d=404`;
    let cancelled = false;
    const probe = new Image();
    probe.onload = () => { if (!cancelled) setLoadedSrc(url); };
    probe.onerror = () => { /* leave initials showing */ };
    probe.src = url;
    return () => { cancelled = true; };
  }, [email, size]);

  const initials = name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const strokeStyle = strokeColor
    ? { boxShadow: `0 0 0 ${strokeWidth}px ${strokeColor}` }
    : {};

  const radius = className.includes("rounded-full") ? "9999px" : "0.75rem";

  // Always render the colored initials first; overlay the gravatar only after it's confirmed loaded.
  return (
    <div
      className={`relative flex items-center justify-center shrink-0 overflow-hidden ${fallbackColor ? "" : "bg-primary/10"} ${className}`}
      style={{
        width: size,
        height: size,
        ...(fallbackColor ? { backgroundColor: fallbackColor } : {}),
        borderRadius: radius,
        ...strokeStyle,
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
      {loadedSrc && (
        <img
          src={loadedSrc}
          alt={name}
          className="absolute inset-0 w-full h-full object-cover"
          style={{ borderRadius: radius }}
        />
      )}
    </div>
  );
};

export default GravatarAvatar;
