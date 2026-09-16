import Image from "next/image";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex max-w-xs flex-col gap-3">
            <a href="#top" className="flex items-center gap-2">
              <Image src="/logo.png" alt="" width={28} height={28} className="h-7 w-7" />
              <span className="font-display text-sm font-semibold text-text-primary">
                Clip<span className="text-accent">Forge</span>
              </span>
            </a>
            <p className="text-xs leading-relaxed text-text-tertiary">
              A media utility for analyzing and downloading authorized YouTube video and audio in supported
              formats.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-sm sm:flex sm:gap-16">
            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-medium uppercase tracking-wide text-text-tertiary">Product</p>
              <a href="#how-it-works" className="text-text-secondary transition-colors hover:text-text-primary">
                How it works
              </a>
              <a href="#formats" className="text-text-secondary transition-colors hover:text-text-primary">
                Formats
              </a>
              <a href="#faq" className="text-text-secondary transition-colors hover:text-text-primary">
                FAQ
              </a>
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-medium uppercase tracking-wide text-text-tertiary">Usage</p>
              <p className="text-text-secondary">Authorized content only</p>
              <p className="text-text-secondary">No account required</p>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-border pt-6 text-xs text-text-tertiary">
          ClipForge only processes videos and playlists you own, created, or are otherwise explicitly authorized
          to download. It is not affiliated with YouTube or Google.
        </div>
      </div>
    </footer>
  );
}
