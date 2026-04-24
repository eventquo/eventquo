import { useState } from "react";
import { Link2, Twitter, Linkedin, Facebook, Mail, Check } from "lucide-react";
import { toast } from "sonner";

interface ShareBarProps {
  url: string;
  title: string;
  description?: string;
}

const ShareBar = ({ url, title, description = "" }: ShareBarProps) => {
  const [copied, setCopied] = useState(false);
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const encodedDesc = encodeURIComponent(description);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  };

  const links = [
    {
      icon: Twitter,
      label: "Share on X",
      href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
    },
    {
      icon: Linkedin,
      label: "Share on LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      icon: Facebook,
      label: "Share on Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
    {
      icon: Mail,
      label: "Share via email",
      href: `mailto:?subject=${encodedTitle}&body=${encodedDesc}%0A%0A${encodedUrl}`,
    },
  ];

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mr-2">
        Share
      </span>
      <button
        onClick={copyLink}
        className="w-10 h-10 rounded-full border border-border bg-background hover:bg-accent hover:text-accent-foreground hover:border-accent transition-all flex items-center justify-center"
        aria-label="Copy link"
        title="Copy link"
      >
        {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
      </button>
      {links.map((l) => (
        <a
          key={l.label}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={l.label}
          title={l.label}
          className="w-10 h-10 rounded-full border border-border bg-background hover:bg-accent hover:text-accent-foreground hover:border-accent transition-all flex items-center justify-center"
        >
          <l.icon className="w-4 h-4" />
        </a>
      ))}
    </div>
  );
};

export default ShareBar;
