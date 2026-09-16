import { Check } from "lucide-react";
import { formatBytes } from "@/lib/format";
import type { FormatOption } from "@/lib/types";
import { audioSignalLevel, SignalBars, videoSignalLevel } from "./signal-bars";

interface FormatSelectorProps {
  formats: FormatOption[];
  selectedFormatId: string | null;
  onSelect: (formatId: string) => void;
  disabled?: boolean;
}

export function FormatSelector({ formats, selectedFormatId, onSelect, disabled }: FormatSelectorProps) {
  const videoFormats = formats.filter((f) => f.kind === "combined" || f.kind === "video");
  const audioFormats = formats.filter((f) => f.kind === "audio");

  return (
    <div className="flex flex-col gap-5 animate-fade-in-up">
      {videoFormats.length > 0 && (
        <FormatGroup
          title="Video"
          items={videoFormats}
          selectedFormatId={selectedFormatId}
          onSelect={onSelect}
          disabled={disabled}
        />
      )}
      {audioFormats.length > 0 && (
        <FormatGroup
          title="Audio only"
          items={audioFormats}
          selectedFormatId={selectedFormatId}
          onSelect={onSelect}
          disabled={disabled}
        />
      )}
    </div>
  );
}

interface FormatGroupProps {
  title: string;
  items: FormatOption[];
  selectedFormatId: string | null;
  onSelect: (formatId: string) => void;
  disabled?: boolean;
}

function FormatGroup({ title, items, selectedFormatId, onSelect, disabled }: FormatGroupProps) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">{title}</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map((format) => {
          const isSelected = format.format_id === selectedFormatId;
          const level = format.kind === "audio" ? audioSignalLevel(format.label) : videoSignalLevel(format.height);
          return (
            <button
              key={format.format_id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(format.format_id)}
              aria-pressed={isSelected}
              className={`relative flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${
                isSelected
                  ? "border-accent bg-accent-soft shadow-[0_0_0_1px_var(--accent-soft)]"
                  : "border-border bg-surface-raised hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-raised"
              }`}
            >
              {isSelected && (
                <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-accent-fg">
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <SignalBars level={level} active={isSelected} />
                <span className="text-sm font-medium text-text-primary">{format.label}</span>
              </span>
              <span className="text-xs text-text-tertiary">
                {format.ext.toUpperCase()} · {formatBytes(format.filesize_bytes)}
                {format.filesize_approximate && format.filesize_bytes ? " (approx.)" : ""}
              </span>
              {format.recommended && (
                <span className="mt-1 rounded-full bg-surface-raised px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-text-secondary">
                  Recommended
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
