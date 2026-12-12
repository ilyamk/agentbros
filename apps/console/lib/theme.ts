/** Console colours are independent of film palettes. */
export const brand = {
  dark: { background: "#101216", text: "#f1f5f9", accent: "#70c6ff" },
  light: { background: "#f3f5f8", text: "#17212d", accent: "#00649c" },
} as const;
export type ThemeName = keyof typeof brand;
