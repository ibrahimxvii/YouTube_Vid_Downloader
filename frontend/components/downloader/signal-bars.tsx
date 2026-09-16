interface SignalBarsProps {
  level: 1 | 2 | 3 | 4;
  active?: boolean;
}

const HEIGHTS = [4, 7, 10, 13];

/** Compact quality indicator - a quick visual read of "how good is this" that
 * doesn't require parsing numbers, alongside the exact label text. */
export function SignalBars({ level, active }: SignalBarsProps) {
  return (
    <span className="flex items-end gap-[2px]" aria-hidden="true">
      {HEIGHTS.map((h, i) => (
        <span
          key={h}
          style={{ height: `${h}px` }}
          className={`w-[3px] rounded-full transition-colors ${
            i < level ? (active ? "bg-accent" : "bg-text-secondary") : "bg-border-strong"
          }`}
        />
      ))}
    </span>
  );
}

export function videoSignalLevel(height: number | null): 1 | 2 | 3 | 4 {
  if (!height) return 1;
  if (height >= 1440) return 4;
  if (height >= 720) return 3;
  if (height >= 480) return 2;
  return 1;
}

export function audioSignalLevel(label: string): 1 | 2 | 3 | 4 {
  const match = /(\d+)\s*kbps/i.exec(label);
  const kbps = match ? Number(match[1]) : 0;
  if (kbps >= 192) return 4;
  if (kbps >= 128) return 3;
  if (kbps >= 64) return 2;
  return 1;
}
