const ACTIVE_BATCH_KEY = "clipforge:active_batch_id";

export function getPersistedBatchId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_BATCH_KEY);
  } catch {
    return null;
  }
}

export function setPersistedBatchId(batchId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_BATCH_KEY, batchId);
  } catch {
    // localStorage unavailable (private browsing, disabled storage) - non-fatal
  }
}

export function clearPersistedBatchId(): void {
  try {
    window.localStorage.removeItem(ACTIVE_BATCH_KEY);
  } catch {
    // ignore
  }
}
