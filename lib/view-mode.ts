export const VIEW_MODE_COOKIE = "jr_view_mode";

export const VIEW_MODES = ["auto", "mobile", "desktop"] as const;

export type ViewMode = (typeof VIEW_MODES)[number];

export function normalizeViewMode(value: unknown): ViewMode {
  return VIEW_MODES.includes(value as ViewMode) ? (value as ViewMode) : "auto";
}

export function saveViewModeCookie(mode: ViewMode) {
  if (typeof document === "undefined") return;

  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${VIEW_MODE_COOKIE}=${mode}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}
