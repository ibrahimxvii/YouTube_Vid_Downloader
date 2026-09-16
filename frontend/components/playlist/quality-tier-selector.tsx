import { SignalBars } from "@/components/downloader/signal-bars";
import type { QualityOption } from "@/lib/types";

function levelForOption(option: QualityOption): 1 | 2 | 3 | 4 {
  if (option.kind === "audio") return 2;
  const height = option.height ?? 0;
  if (height >= 1440) return 4;
  if (height >= 720) return 3;
  if (height >= 480) return 2;
  return 1;
}

interface QualityTierSelectorProps {
  options: QualityOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
}

export function QualityTierSelector({ options, selectedId, onSelect, disabled }: QualityTierSelectorProps) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">
        Quality for selected items
      </h3>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isSelected = option.id === selectedId;
          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(option.id)}
              aria-pressed={isSelected}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-all active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${
                isSelected
                  ? "border-accent bg-accent-soft text-text-primary"
                  : "border-border-strong text-text-secondary hover:border-text-tertiary hover:text-text-primary"
              }`}
            >
              <SignalBars level={levelForOption(option)} active={isSelected} />
              {option.label}
              {option.recommended && <span className="ml-0.5 text-[11px] text-text-tertiary">Recommended</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-text-tertiary">
        Applied to every selected item. Items without this exact quality automatically use the
        closest available one instead.
      </p>
    </div>
  );
}
