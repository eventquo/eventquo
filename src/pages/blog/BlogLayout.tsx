import { ReactNode } from "react";
import { Link } from "react-router-dom";

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-theme min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
          <a href="https://eventquo.com" className="font-semibold tracking-tight" style={{ fontFamily: "Poppins, sans-serif" }}>EventQuo</a>
          <nav className="flex gap-6 text-sm">
            <Link to="/blog" className="hover:text-primary">Blog</Link>
            <Link to="/auth" className="hover:text-primary">Sign in</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-12">{children}</main>
    </div>
  );
}
