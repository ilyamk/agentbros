import React, { createContext, useContext } from "react";

/** A review render can replace the library's stand-in scenes without changing production props. */
export const PreviewSource = createContext<{
  shot: React.ReactNode;
  reverse: React.ReactNode;
  foreground: React.ReactNode;
} | null>(null);

export function usePreviewSource(reverse = false) {
  const source = useContext(PreviewSource);
  return reverse ? source?.reverse : source?.shot;
}
