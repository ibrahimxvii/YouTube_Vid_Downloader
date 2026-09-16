"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { type FormEvent } from "react";

interface UrlInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isSubmitting: boolean;
  hasError?: boolean;
}

export function UrlInput({ value, onChange, onSubmit, isSubmitting, hasError }: UrlInputProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !value.trim()) return;
    onSubmit();
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <form onSubmit={handleSubmit} className="flex w-full flex-col gap-3 sm:flex-row">
        <label htmlFor="video-url" className="sr-only">
          YouTube video, Shorts, or playlist URL
        </label>
        <input
          id="video-url"
          // Deliberately type="text", not "url": native browser URL validation
          // would show its own unstyled tooltip for malformed input and skip
          // our custom error state, so all validation is handled in JS instead.
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://www.youtube.com/watch?v=..."
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={isSubmitting}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? "url-error" : undefined}
          className="w-full flex-1 rounded-xl border border-border-strong bg-surface-solid px-4 py-3.5 text-[15px] text-text-primary placeholder:text-text-tertiary transition-all focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isSubmitting || !value.trim()}
          className="group inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3.5 text-[15px] font-medium text-accent-fg shadow-[0_0_0_0_var(--accent-glow)] transition-all duration-200 hover:bg-accent-hover hover:shadow-[0_0_20px_var(--accent-glow)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 disabled:hover:shadow-none sm:w-auto"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Analyzing
            </>
          ) : (
            <>
              Analyze
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>
      <p className="px-1 text-xs text-text-tertiary">
        Supports single videos, Shorts, and playlists from youtube.com or youtu.be.
      </p>
    </div>
  );
}
