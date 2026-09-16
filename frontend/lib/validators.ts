const ALLOWED_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
  "www.youtu.be",
]);

/**
 * Fast client-side sanity check before hitting the backend, which remains the
 * authoritative validator. This only exists to give instant feedback and avoid
 * obviously wasted requests.
 */
export function looksLikeSupportedUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return false;

  return true;
}

/**
 * Classifies a URL as a playlist link so the frontend can call the right
 * analyze endpoint. Not authoritative - the backend validates independently.
 */
export function looksLikePlaylistUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return false;

  const hasList = parsed.searchParams.has("list");
  const hasVideo = parsed.searchParams.has("v");
  const isPlaylistPath = parsed.pathname.replace(/\/$/, "") === "/playlist";

  return isPlaylistPath || (hasList && !hasVideo);
}
