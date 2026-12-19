import React from "react";
import { Chevron, Label, SYSTEM_FONT, abs, type Box } from "./kit";
import { face, measure } from "./text";

/**
 * A macOS 26 menu panel (dark), as it drops from the menu bar: rows of 13 pt text, right-aligned shortcuts, a
 * submenu chevron, separators, disabled rows and the blue highlight. Measured on the Contacts File ▸ Export reference
 * of 2026-12-19 (out/qa/okko-lessons/refs/macos-2026-12-19/contacts-file-export-menu.jpg, git-ignored, 1.75 px a
 * point): rows 24.4 pt, separators 11 pt, 4.3 pt padding, text 16 pt in, shortcuts 19 pt from the right edge, a
 * submenu 4.6 pt over its parent with its first row level with the parent row.
 */

export type MenuItem =
  | { separator: true }
  | {
      id: string;
      label: string;
      shortcut?: string;
      disabled?: boolean;
      submenu?: boolean;
      icon?: "print";
    };

export const MENU = { pad: 4.3, rowH: 24.4, sepH: 11, textX: 16, iconTextX: 37, right: 19, radius: 12.5, size: 13 };

/** Panel width: the widest row's text plus the shortcut column, as AppKit sizes a menu. */
export const menuWidth = (items: MenuItem[], minWidth = 0) => {
  let text = 0;
  let shortcut = 0;
  for (const item of items) {
    if ("separator" in item) continue;
    const x = item.icon ? MENU.iconTextX : MENU.textX;
    text = Math.max(text, x + measure(item.label, face(MENU.size)));
    if (item.shortcut) shortcut = Math.max(shortcut, measure(item.shortcut, face(MENU.size)));
    if (item.submenu) shortcut = Math.max(shortcut, 10);
  }
  return Math.max(minWidth, Math.ceil(text + (shortcut ? 48 + shortcut : 40) + MENU.right));
};

/** Row boxes (relative to the panel) keyed by item id, and the panel's height. */
export const menuRows = (items: MenuItem[], width: number) => {
  const rows: Record<string, Box> = {};
  let y = MENU.pad;
  for (const item of items) {
    if ("separator" in item) {
      y += MENU.sepH;
      continue;
    }
    rows[item.id] = [MENU.pad, y, width - 2 * MENU.pad, MENU.rowH];
    y += MENU.rowH;
  }
  return { rows, height: y + MENU.pad };
};

const PrintGlyph: React.FC<{ x: number; cy: number; color: string }> = ({ x, cy, color }) => (
  <svg width={16} height={14} viewBox="0 0 16 14" style={{ position: "absolute", left: x, top: cy - 7 }}>
    <g fill="none" stroke={color} strokeWidth={1.2} strokeLinejoin="round">
      <rect x="4" y="1" width="8" height="3.5" rx="0.6" />
      <rect x="1" y="4.5" width="14" height="6" rx="1.6" />
      <rect x="4" y="8.5" width="8" height="4.5" rx="0.6" fill="#2A2A2A" />
    </g>
  </svg>
);

/** One panel at (x, y): its rows, `highlight` (an item id) in blue. `t` fades it in (0..1). */
export const MacMenu: React.FC<{
  items: MenuItem[];
  x: number;
  y: number;
  width?: number;
  highlight?: string;
  t?: number;
}> = ({ items, x, y, width, highlight, t = 1 }) => {
  const w = width ?? menuWidth(items);
  const { rows, height } = menuRows(items, w);
  let sepY = MENU.pad;
  return (
    <div
      style={{
        ...abs(x, y, w, height),
        opacity: t,
        borderRadius: MENU.radius,
        background: "rgba(44,44,44,0.86)",
        backdropFilter: "blur(24px) saturate(1.4)",
        boxShadow:
          "0 0 0 0.5px rgba(0,0,0,0.7), inset 0 0 0 0.5px rgba(255,255,255,0.16), 0 10px 30px rgba(0,0,0,0.45)",
        fontFamily: SYSTEM_FONT,
      }}
    >
      {items.map((item, i) => {
        if ("separator" in item) {
          const top = sepY + MENU.sepH / 2;
          sepY += MENU.sepH;
          return (
            <div
              key={`sep-${i}`}
              style={{ ...abs(MENU.textX - 1, top - 0.5, w - 2 * MENU.textX + 2, 1), background: "#3B3B3B" }}
            />
          );
        }
        sepY += MENU.rowH;
        const box = rows[item.id]!;
        const cy = box[1] + MENU.rowH / 2;
        const hot = highlight === item.id && !item.disabled;
        const color = item.disabled ? "#6E6E6E" : hot ? "#FFFFFF" : "#E5E5E5";
        return (
          <React.Fragment key={item.id}>
            {hot ? <div style={{ ...abs(...box), borderRadius: 8, background: "#3478F5" }} /> : null}
            {item.icon === "print" ? <PrintGlyph x={MENU.textX} cy={cy} color={color} /> : null}
            <Label x={item.icon ? MENU.iconTextX : MENU.textX} cy={cy} size={MENU.size} weight={500} color={color}>
              {item.label}
            </Label>
            {item.shortcut ? (
              <Label
                x={w - MENU.right}
                cy={cy}
                size={MENU.size}
                anchor="right"
                color={item.disabled ? "#5E5E5E" : hot ? "#FFFFFF" : "#8E8E8E"}
                letterSpacing={2}
              >
                {item.shortcut}
              </Label>
            ) : null}
            {item.submenu ? (
              <Chevron
                cx={w - MENU.right - 3}
                cy={cy}
                dir="right"
                size={10}
                weight={1.7}
                color={hot ? "#FFFFFF" : "#C8C8C8"}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </div>
  );
};
