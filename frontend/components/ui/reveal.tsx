"use client";

import { useEffect, useRef, useState } from "react";

interface RevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "li";
}

/**
 * Scroll-triggered fade/rise-in. Renders fully visible by default (safe for
 * no-JS and for the first paint) and only arms itself for the hidden ->
 * visible transition once mounted, so there's no risk of content getting
 * stuck invisible if IntersectionObserver never fires.
 */
export function Reveal({ children, delay = 0, className = "", as = "div" }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Already in view at mount time - no need to animate, just show it.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.9) {
      setVisible(true);
      return;
    }

    setReady(true);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const dataProps = {
    "data-reveal-ready": ready || undefined,
    "data-reveal-visible": visible || undefined,
    className: `reveal ${className}`,
    style: delay ? { transitionDelay: `${delay}ms` } : undefined,
  };

  if (as === "li") {
    return (
      <li ref={ref as React.RefObject<HTMLLIElement | null>} {...dataProps}>
        {children}
      </li>
    );
  }

  return (
    <div ref={ref as React.RefObject<HTMLDivElement | null>} {...dataProps}>
      {children}
    </div>
  );
}
