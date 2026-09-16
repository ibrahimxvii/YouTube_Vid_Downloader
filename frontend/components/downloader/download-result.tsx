import { CheckCircle2, Download, RotateCcw } from "lucide-react";
import { formatBytes } from "@/lib/format";

interface DownloadResultProps {
  filename: string;
  sizeBytes: number | null;
  fileUrl: string;
  onReset: () => void;
}

export function DownloadResult({ filename, sizeBytes, fileUrl, onReset }: DownloadResultProps) {
  return (
    <div className="flex flex-col gap-4 animate-fade-in-up">
      <div className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success-soft px-4 py-3.5">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success animate-fade-in" strokeWidth={2.25} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-text-primary" title={filename}>
            {filename}
          </p>
          <p className="text-xs text-text-tertiary">{formatBytes(sizeBytes)} · Ready to save</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={fileUrl}
          download={filename}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg shadow-[0_0_20px_var(--accent-glow)] transition-all duration-200 hover:bg-accent-hover active:scale-[0.97]"
        >
          <Download className="h-4 w-4" />
          Save file
        </a>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border-strong px-4 py-2.5 text-sm font-medium text-text-secondary transition-all duration-200 hover:border-text-tertiary hover:text-text-primary active:scale-[0.97]"
        >
          <RotateCcw className="h-4 w-4" />
          Start another
        </button>
      </div>
    </div>
  );
}
