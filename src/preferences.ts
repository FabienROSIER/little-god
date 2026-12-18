export type Quality = 0 | 1 | 2;
export type Preferences = { audio: boolean; quality: Quality };
const KEY = "little-god-preferences-v1";
export function loadPreferences(): Preferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (typeof saved === "object" && saved !== null) {
      const audio = "audio" in saved ? saved.audio : undefined;
      const quality = "quality" in saved ? saved.quality : undefined;
      return {
        audio: typeof audio === "boolean" ? audio : true,
        quality: quality === 1 || quality === 2 ? quality : 0,
      };
    }
  } catch {
    // Storage and bad preferences must not block opening an island.
  }
  return { audio: true, quality: 0 };
}
export function savePreferences(preferences: Preferences) {
  try {
    localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Settings still apply this session if the browser blocks storage.
  }
}
