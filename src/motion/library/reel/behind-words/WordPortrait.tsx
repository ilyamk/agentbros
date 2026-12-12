import React from "react";
import { PrintPortrait } from "../../scenes/PrintPortrait";
import type { LibraryItem } from "../../types";

/** Keep the operator's own anchor and place the hairline at the bottom of its reading area. */
export const withWordPortrait = (item: LibraryItem): LibraryItem => {
  const Word = item.component;
  const previewComponent: React.FC<Record<string, unknown>> = (p) => {
    if (p.ground === "transparent") return <Word {...p} />;
    const anchor = Number(p.anchorY ?? 720);
    const offset = item.id === "behind-the-bill" ? 174 : item.id === "behind-headline-wall" ? 180 : 64;
    return (
      <PrintPortrait ground={String(p.ground)} top={(anchor + offset) / 1920} push={0.84}>
        <Word {...p} ground="transparent" />
      </PrintPortrait>
    );
  };
  return { ...item, previewComponent };
};
