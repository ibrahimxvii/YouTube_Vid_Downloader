"use client";

import { Menu, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#formats", label: "Formats" },
  { href: "#faq", label: "FAQ" },
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 glass-nav border-b border-border">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <a href="#top" className="flex items-center gap-2">
          <Image src="/logo.png" alt="" width={36} height={36} priority className="h-9 w-9" />
          <span className="font-display text-[17px] font-semibold tracking-tight text-text-primary">
            Clip<span className="text-accent">Forge</span>
          </span>
        </a>

        <nav className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm text-text-secondary transition-colors hover:text-text-primary"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-4 md:flex">
          <p className="text-xs text-text-tertiary">Authorized content only</p>
          <a
            href="#top"
            className="rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg transition-all duration-200 hover:bg-accent-hover hover:shadow-[0_0_16px_var(--accent-glow)] active:scale-[0.96]"
          >
            Analyze a link
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong text-text-secondary transition-transform duration-200 active:scale-90 md:hidden"
        >
          {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {menuOpen && (
        <nav className="glass-panel animate-fade-in-up mx-4 mb-4 flex flex-col gap-1 rounded-xl p-2 md:hidden">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-raised hover:text-text-primary"
            >
              {link.label}
            </a>
          ))}
          <a
            href="#top"
            onClick={() => setMenuOpen(false)}
            className="mt-1 rounded-lg bg-accent px-3 py-2.5 text-center text-sm font-medium text-accent-fg"
          >
            Analyze a link
          </a>
        </nav>
      )}
    </header>
  );
}
