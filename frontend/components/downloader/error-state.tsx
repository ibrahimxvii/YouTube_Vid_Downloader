import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  id?: string;
}

export function ErrorState({ message, onRetry, retryLabel = "Try again", id }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3.5 animate-fade-in-up"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
      <div className="flex-1">
        <p id={id} className="text-sm leading-relaxed text-text-primary">
          {message}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-danger transition-colors hover:text-text-primary active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {retryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
