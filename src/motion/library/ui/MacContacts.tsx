import React from "react";
import { useCurrentFrame } from "remotion";
import { z } from "zod";
import { Chevron, Label, TrafficLights, WindowFrame, abs, type Box } from "./macos/kit";
import { MAC_LOCALES, textOf } from "./macos/locale";
import { MacMenu } from "./macos/menu";
import { face, measure } from "./macos/text";
import { FolderIcon } from "./finder/icons";
import { finderText } from "./finder/labels";
import { ActionGlyph, PlusGlyph, SearchGlyph, SidebarGlyph, UpDown, type CardAction } from "./contacts/icons";
import { CONTACTS_LABELS as T, contactsSelected, vcardName } from "./contacts/labels";
import {
  K,
  displayName,
  initialsOf,
  listRows,
  listY,
  menuGeometry,
  resolveContacts,
  sheetGeometry,
  sidebarRows,
  type Contact,
  type ContactsInput,
  type ContactsState,
} from "./contacts/model";

/**
 * MacContacts: a pixel-faithful replica of macOS 26 Contacts (dark), rebuilt at 1:1 from 1x window captures dated
 * 2026-12-19 (window 931 x 438 pt).
 *
 * - The window: the sidebar (All Contacts, each account's group, Directories), the list sorted by last name under
 *   letter headers with initials avatars, and the selected contact's card (avatar, name, message/call/video/mail,
 *   fields, Notes). ⌘A (`selectAll`) runs the blue selection down the list and the card pane reads "N Contacts
 *   Selected".
 * - File ▸ Export ▸ Export vCard…: the File menu and its Export submenu are drawn as they drop from the menu bar
 *   (`menuOrigin`, window coordinates, may lie outside the window), and the vCard save sheet with the export's own
 *   name ("Alex Morgan and 312 others"), Tags, Where (Downloads) and Cancel/Save.
 * - `locale`: "en" or "ru": every label is macOS's own localisation (contacts/labels.ts names each string's .loctable
 *   and key). Demo people only (Alex Morgan's colleagues, 555-01xx numbers); tracked defaults hold no addresses.
 * - Motion is a frame-pure `script` (30 fps): select, selectAll, group, openMenu, highlight, closeMenu, exportVcard,
 *   closeSheet, scroll, hover, press. `macContactsLayout(props, frame)` returns boxes with locale-independent names.
 */

const fieldSchema = z.object({
  label: z.enum(["mobile", "work", "home", "email"]).describe("Field label: macOS's own label in the locale"),
  value: z.string(),
});
const tints = ["purple", "blue", "red", "green", "orange", "grey"] as const;
const contactSchema = z.object({
  id: z.string().describe("Locale-independent id: layout target contact.<id>"),
  first: z.string().default(""),
  last: z.string().default(""),
  company: z.string().optional(),
  tint: z
    .enum(tints)
    .default("purple")
    .describe("The card's backdrop colour (macOS derives it from the contact's poster)"),
  fields: z.array(fieldSchema).default([]).describe("Phone and email rows of the card, in order"),
  note: z.string().optional(),
});
const accountSchema = z.object({
  id: z.string().describe("Layout target group.<id>"),
  kind: z.enum(["icloud", "mac", "other"]),
  name: z.string().optional().describe("Shown name for kind 'other' (its header and 'All <name>')"),
});

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");
const duration = z.number().min(1).optional().describe("Transition length in frames");

export const macContactsEventSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("select"), at, duration, contact: z.string() })
    .describe("Click a contact row: its card shows"),
  z
    .object({ type: z.literal("selectAll"), at, duration })
    .describe("⌘A (Edit ▸ Select All): the selection runs down the list (14 frames) and the card pane counts them"),
  z.object({ type: z.literal("group"), at, duration, group: z.string() }).describe("Click a sidebar group (all, <id>)"),
  z.object({ type: z.literal("openMenu"), at, duration }).describe("Click File in the menu bar: the File menu drops"),
  z
    .object({ type: z.literal("highlight"), at, duration, item: z.string().nullable() })
    .describe(
      "Highlight a File menu row (newCard … export, print); 'export' opens the Export submenu; 'vcard' or 'archive' highlights a submenu row",
    ),
  z.object({ type: z.literal("closeMenu"), at, duration }).describe("Dismiss the menu"),
  z
    .object({ type: z.literal("exportVcard"), at, duration })
    .describe("Choose Export vCard…: the menu closes and the save sheet drops in"),
  z.object({ type: z.literal("closeSheet"), at, duration }).describe("Cancel or Save: the sheet closes"),
  z
    .object({ type: z.literal("scroll"), at, duration, to: z.number().min(0) })
    .describe("Scroll the list to `to` points of content"),
  z
    .object({ type: z.literal("hover"), at, duration, target: z.string().nullable() })
    .describe("Hover highlight on a layout target; null clears"),
  z.object({ type: z.literal("press"), at, duration, target: z.string() }).describe("Momentary pressed button"),
]);

const person = (id: string, first: string, last: string, phone: string, tint: (typeof tints)[number] = "purple") => ({
  id,
  first,
  last,
  tint,
  fields: [{ label: "mobile" as const, value: phone }],
});

const defaultContacts = [
  person("alex-morgan", "Alex", "Morgan", "+1 (555) 010-0100"),
  person("jordan-lee", "Jordan", "Lee", "+1 (555) 010-0142", "blue"),
  person("taylor-kim", "Taylor", "Kim", "+1 (555) 010-0187", "green"),
  person("sam-rivera", "Sam", "Rivera", "+1 (555) 010-0123", "orange"),
  person("casey-adams", "Casey", "Adams", "+1 (555) 010-0110"),
  person("riley-baker", "Riley", "Baker", "+1 (555) 010-0115", "blue"),
  person("morgan-blake", "Morgan", "Blake", "+1 (555) 010-0119", "red"),
  person("jamie-carter", "Jamie", "Carter", "+1 (555) 010-0127"),
  person("avery-chen", "Avery", "Chen", "+1 (555) 010-0131", "green"),
  person("drew-collins", "Drew", "Collins", "+1 (555) 010-0135", "grey"),
  person("quinn-davis", "Quinn", "Davis", "+1 (555) 010-0139"),
  person("harper-ellis", "Harper", "Ellis", "+1 (555) 010-0146", "orange"),
  person("reese-foster", "Reese", "Foster", "+1 (555) 010-0150", "blue"),
  person("parker-gray", "Parker", "Gray", "+1 (555) 010-0154"),
  person("rowan-hayes", "Rowan", "Hayes", "+1 (555) 010-0158", "red"),
  person("skyler-hughes", "Skyler", "Hughes", "+1 (555) 010-0162"),
  person("emerson-james", "Emerson", "James", "+1 (555) 010-0166", "green"),
  person("finley-kelly", "Finley", "Kelly", "+1 (555) 010-0170"),
  person("hayden-lopez", "Hayden", "Lopez", "+1 (555) 010-0174", "orange"),
  person("logan-mills", "Logan", "Mills", "+1 (555) 010-0178"),
  person("peyton-nash", "Peyton", "Nash", "+1 (555) 010-0182", "blue"),
  person("cameron-ortiz", "Cameron", "Ortiz", "+1 (555) 010-0186"),
  person("dakota-price", "Dakota", "Price", "+1 (555) 010-0190", "grey"),
  person("kendall-reed", "Kendall", "Reed", "+1 (555) 010-0194"),
];

export const macContactsSchema = z.object({
  width: z.number().min(700).default(K.windowW).describe("Window width in points (reference: 931)"),
  height: z.number().min(380).default(K.windowH).describe("Window height in points (reference: 438)"),
  scale: z.number().positive().default(1).describe("Uniform scale of the whole window"),
  shadow: z.boolean().default(true).describe("Draw the macOS window shadow"),
  active: z.boolean().default(true).describe("Key window: coloured traffic lights (close greys out behind the sheet)"),
  locale: z.enum(MAC_LOCALES).default("en").describe("Interface language: en or ru (macOS's own strings)"),
  accounts: z
    .array(accountSchema)
    .default([
      { id: "icloud", kind: "icloud" },
      { id: "mac", kind: "mac" },
    ])
    .describe("Sidebar accounts under All Contacts, each with its 'All …' group"),
  contacts: z.array(contactSchema).default(defaultContacts).describe("Cards; the list sorts them by last name"),
  total: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Cards in All Contacts (default: contacts.length); sets the selected count and the vCard name"),
  me: z.string().default("Alex Morgan").describe("My Card's name: the exported vCard is named after it"),
  selected: z
    .string()
    .nullable()
    .default("jordan-lee")
    .describe("Selected contact id at frame 0, 'all' (after ⌘A), or null"),
  group: z.string().default("all").describe("Selected sidebar group: all or an account id"),
  scroll: z
    .number()
    .min(0)
    .default(14)
    .describe("List scroll at frame 0 (14 tucks the first letter header as in the reference)"),
  menu: z.enum(["none", "file", "export"]).default("none").describe("Menu open at frame 0: File, or File with Export"),
  menuOrigin: z
    .tuple([z.number(), z.number()])
    .default([92, 0])
    .describe("Top-left of the File menu in window points (under the File title of the desktop's menu bar)"),
  sheet: z.boolean().default(false).describe("The vCard save sheet open at frame 0"),
  folder: z.string().default("Downloads").describe("The save sheet's Where folder (system names are localised)"),
  hover: z.string().optional().describe("Initial hover target"),
  script: z.array(macContactsEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
});

export type MacContactsProps = z.input<typeof macContactsSchema>;
export const macContactsDefaults: z.output<typeof macContactsSchema> = macContactsSchema.parse({});
type Parsed = z.output<typeof macContactsSchema>;

const toInput = (p: Parsed): ContactsInput => ({
  selected: p.selected,
  group: p.group,
  menu: p.menu,
  sheet: p.sheet,
  scroll: p.scroll,
  hover: p.hover,
  script: p.script as ContactsInput["script"],
});

const C = {
  sidebar: "#262729",
  list: "#212224",
  edge: "#2F2E34",
  pill: "#3F4042",
  text: "#ECECEE",
  header: "#7E7F82",
  sep: "#36373A",
  blue: "#3F8DF9",
  capsule: "rgba(255,255,255,0.09)",
  pane: "#2A2A2D",
};

/** Card backdrops: top, middle, bottom (the purple one sampled from the reference). */
const TINT: Record<(typeof tints)[number], [string, string, string]> = {
  purple: ["#6B7290", "#3B305F", "#17132E"],
  blue: ["#6A86A8", "#2B4A78", "#0F1B33"],
  red: ["#EE7E8A", "#B83A30", "#6E1A14"],
  green: ["#7A9A88", "#2F5A45", "#10251C"],
  orange: ["#D9A070", "#94552A", "#3B1E0C"],
  grey: ["#7C7F86", "#45474D", "#1C1D21"],
};

const paneX = (_p: Parsed) => K.sidebarW + K.listW;
const paneW = (p: Parsed) => p.width - paneX(p);

/** The Edit capsule: 48 pt for "Edit" in the reference, wider for a longer word. */
const editWidth = (locale: Parsed["locale"]) =>
  Math.max(K.card.edit[2], Math.ceil(measure(textOf(T.edit, locale), face(13, 500)) + 24));

// ---------- layout ----------

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left at `frame`: window, close, minimize, zoom,
 * sidebarToggle, add, search, group.all, group.<id>, contact.<id> (rows in view), card.edit, card.<message|call|video|
 * mail>; with the menu open: menu.file, menu.file.<newCard|…|export|print>, and with Export: menu.export,
 * menu.export.<vcard|archive>; with the sheet: sheet, sheet.name, sheet.tags, sheet.where, sheet.cancel, sheet.save
 * (only those while it is up).
 */
export const macContactsLayout = (props: MacContactsProps = {}, frame = 0): Record<string, Box> => {
  const p = macContactsSchema.parse(props);
  const s = resolveContacts(toInput(p), frame);
  const k = p.scale;
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box) => {
    out[name] = [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
  };
  put("window", [0, 0, p.width, p.height]);
  if (s.sheetT > 0.5) {
    const g = sheetGeometry(p.locale, p.width);
    put("sheet", g.sheet);
    put("sheet.name", g.name);
    put("sheet.tags", g.tags);
    put("sheet.where", g.where);
    put("sheet.cancel", g.cancel);
    put("sheet.save", g.save);
    return out;
  }
  ["close", "minimize", "zoom"].forEach((n, i) => put(n, [19 + 23 * i, 19, 14, 14]));
  put("sidebarToggle", [K.toggle.cx - 18, 8, 36, 36]);
  put("add", [K.add.cx - 18, 8, 36, 36]);
  put("search", K.search);
  put("group.all", [K.sidebar.pill.x, K.sidebar.allCy - 15, K.sidebar.pill.w, 30]);
  for (const g of sidebarRows(p.accounts, p.locale).groups)
    put(`group.${g.id}`, [K.sidebar.pill.x, g.itemCy - 14, K.sidebar.pill.w, 28]);
  const { rows } = listRows(p.contacts as Contact[]);
  for (const r of rows) {
    const top = Math.max(K.list.top, listY(r.y, s.scroll));
    const bottom = Math.min(p.height, listY(r.y, s.scroll) + K.list.rowH);
    if (bottom - top > 6) put(`contact.${r.contact.id}`, [K.list.pillX, top, K.list.pillW, bottom - top]);
  }
  const px = paneX(p);
  const pw = paneW(p);
  if (s.selected && s.selected !== "all") {
    const ew = editWidth(p.locale);
    put("card.edit", [px + pw - 6 - ew, K.card.edit[1], ew, K.card.edit[3]]);
    (["message", "call", "video", "mail"] as const).forEach((a, i) => {
      const cx = px + pw / 2 + (i - 1.5) * K.card.actionPitch;
      put(`card.${a}`, [
        cx - K.card.actionD / 2,
        K.card.actionsCy - K.card.actionD / 2,
        K.card.actionD,
        K.card.actionD,
      ]);
    });
  }
  if (s.menuT > 0.5) {
    const m = menuGeometry(p.locale, p.menuOrigin);
    for (const [n, b] of Object.entries(m.out)) {
      if (n.startsWith("menu.export") && s.menu !== "export") continue;
      put(n, b);
    }
  }
  return out;
};

// ---------- drawing ----------

const Circle: React.FC<{ cx: number; cy: number; d: number; children?: React.ReactNode; bg?: string }> = ({
  cx,
  cy,
  d,
  children,
  bg = "rgba(255,255,255,0.10)",
}) => (
  <div
    style={{
      ...abs(cx - d / 2, cy - d / 2, d, d),
      borderRadius: "50%",
      background: bg,
      boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.16), 0 0 0 0.5px rgba(0,0,0,0.45)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {children}
  </div>
);

const Avatar: React.FC<{ cx: number; cy: number; d: number; initials: string }> = ({ cx, cy, d, initials }) => (
  <div
    style={{
      ...abs(cx - d / 2, cy - d / 2, d, d),
      borderRadius: "50%",
      background: "linear-gradient(180deg, #5E5870 0%, #3F3951 100%)",
    }}
  >
    <Label x={d / 2} cy={d / 2 + 0.5} size={d * 0.42} weight={700} anchor="center" color="#F2F2F4">
      {initials}
    </Label>
  </div>
);

const Sidebar: React.FC<{ p: Parsed; s: ContactsState }> = ({ p, s }) => {
  const sb = K.sidebar;
  const rows = sidebarRows(p.accounts, p.locale);
  const pill = (cy: number, id: string) => {
    const sel = s.group === id;
    const hov = s.hover === `group.${id}`;
    return sel || hov ? (
      <div
        style={{
          ...abs(sb.pill.x, cy - sb.pill.h / 2, sb.pill.w, sb.pill.h),
          borderRadius: sb.pill.r,
          background: sel ? C.pill : "rgba(255,255,255,0.05)",
        }}
      />
    ) : null;
  };
  return (
    <>
      <div style={{ ...abs(0, 0, K.sidebarW - 1, p.height), background: C.sidebar }} />
      <div style={{ ...abs(K.sidebarW - 1, 0, 1, p.height), background: C.edge }} />
      {pill(sb.allCy, "all")}
      <Label x={sb.textX} cy={sb.allCy} size={13} weight={s.group === "all" ? 700 : 400} color={C.text}>
        {textOf(T.allContacts, p.locale)}
      </Label>
      {rows.groups.map((g) => (
        <React.Fragment key={g.id}>
          <Label x={sb.textX} cy={g.headerCy} size={11} weight={700} color={C.header} maxWidth={190}>
            {g.title}
          </Label>
          {pill(g.itemCy, g.id)}
          <Label
            x={sb.textX}
            cy={g.itemCy}
            size={13}
            weight={s.group === g.id ? 700 : 400}
            color={C.text}
            maxWidth={190}
          >
            {g.item}
          </Label>
        </React.Fragment>
      ))}
      <Label x={sb.textX} cy={rows.directoriesCy} size={11} weight={700} color={C.header}>
        {textOf(T.directories, p.locale)}
      </Label>
      <Circle cx={K.toggle.cx} cy={K.toggle.cy} d={K.toggle.d}>
        <SidebarGlyph />
      </Circle>
    </>
  );
};

const List: React.FC<{ p: Parsed; s: ContactsState; x: number }> = ({ p, s, x }) => {
  const l = K.list;
  const { rows, headers, height } = listRows(p.contacts as Contact[]);
  const local = (v: number) => v - K.sidebarW; // column-relative x
  const allBottom = Math.min(height, Math.max(0, s.allT) * height);
  const isSel = (id: string, y: number) =>
    s.selected === "all" ? y + l.rowH / 2 <= allBottom || s.allT >= 1 : s.selected === id;
  const sticky = [...headers].reverse().find((h) => h.y <= s.scroll) ?? headers[0];
  return (
    <div style={{ ...abs(x, 0, K.listW, p.height), overflow: "hidden", background: C.list }}>
      <div style={{ ...abs(0, l.top, K.listW, p.height - l.top), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: -s.scroll, width: K.listW, height }}>
          {/* ⌘A: one continuous blue block runs down the rows */}
          {s.selected === "all" && allBottom > 0 ? (
            <div
              style={{
                ...abs(local(l.pillX), rows[0]?.y ?? 0, l.pillW, allBottom - (rows[0]?.y ?? 0)),
                borderRadius: 10,
                background: s.sheetT >= 0.5 ? "#3A3A3D" : C.blue,
              }}
            />
          ) : null}
          {headers.map((h) => (
            <Label key={h.letter} x={local(238)} cy={h.y + 8} size={11} weight={700} color={C.header}>
              {h.letter}
            </Label>
          ))}
          {rows.map((r, i) => {
            const sel = isSel(r.contact.id, r.y);
            const next = rows[i + 1];
            const nextSel = next ? isSel(next.contact.id, next.y) : false;
            const hov = s.hover === `contact.${r.contact.id}`;
            return (
              <React.Fragment key={r.contact.id}>
                {sel && s.selected !== "all" ? (
                  <div
                    style={{
                      ...abs(local(l.pillX), r.y + 3, l.pillW, l.rowH - 5),
                      borderRadius: 10,
                      background: C.blue,
                    }}
                  />
                ) : hov && !sel ? (
                  <div
                    style={{
                      ...abs(local(l.pillX), r.y + 3, l.pillW, l.rowH - 5),
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.05)",
                    }}
                  />
                ) : null}
                <Avatar cx={local(l.avatarCx)} cy={r.y + l.rowH / 2} d={l.avatarD} initials={initialsOf(r.contact)} />
                <Label
                  x={local(l.textX)}
                  cy={r.y + l.rowH / 2}
                  size={13}
                  weight={sel ? 700 : 500}
                  color={sel ? "#FFFFFF" : C.text}
                  maxWidth={l.sepRight - l.textX}
                >
                  {displayName(r.contact)}
                </Label>
                {!sel && !nextSel && next && next.y === r.y + l.rowH ? (
                  <div
                    style={{ ...abs(local(l.textX), r.y + l.rowH - 0.5, l.sepRight - l.textX, 1), background: C.sep }}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {/* the sticky letter header under the search field */}
      {sticky ? (
        <div style={{ ...abs(0, l.top, K.listW, l.headerH), background: "rgba(42,43,48,0.92)" }}>
          <Label x={local(238)} cy={l.headerH / 2} size={11} weight={700} color={C.header}>
            {sticky.letter}
          </Label>
        </div>
      ) : null}
      {/* the glass toolbar over the list: add and search */}
      <div style={{ ...abs(0, 0, K.listW, l.top), background: "linear-gradient(180deg, #232427 0%, #222326 100%)" }} />
      <Circle cx={local(K.add.cx)} cy={K.add.cy} d={K.add.d}>
        <PlusGlyph />
      </Circle>
      <div
        style={{
          ...abs(local(K.search[0]), K.search[1], K.search[2], K.search[3]),
          borderRadius: K.search[3] / 2,
          background: C.capsule,
          boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.14), 0 0 0 0.5px rgba(0,0,0,0.5)",
        }}
      >
        <div style={{ position: "absolute", left: 10, top: 10 }}>
          <SearchGlyph />
        </div>
        <Label x={30} cy={K.search[3] / 2} size={13} color="#A0A0A3">
          {textOf(T.search, p.locale)}
        </Label>
      </div>
    </div>
  );
};

const Card: React.FC<{ p: Parsed; s: ContactsState; x: number; w: number }> = ({ p, s, x, w }) => {
  const c = K.card;
  if (s.selected === "all") {
    const n = p.total ?? p.contacts.length;
    return (
      <div style={{ ...abs(x, 0, w, p.height), background: C.pane, overflow: "hidden" }}>
        <Label x={w / 2} cy={219} size={14} weight={700} anchor="center" color="#8A8A8D" style={{ opacity: s.allT }}>
          {contactsSelected(n, p.locale)}
        </Label>
      </div>
    );
  }
  const contact = p.contacts.find((k) => k.id === s.selected);
  if (!contact) return <div style={{ ...abs(x, 0, w, p.height), background: C.pane }} />;
  const [top, mid, bottom] = TINT[contact.tint];
  const cx = w / 2;
  let y = c.firstBoxTop;
  const fields = contact.fields;
  const fieldsH = fields.length * c.fieldH;
  return (
    <div
      style={{
        ...abs(x, 0, w, p.height),
        overflow: "hidden",
        background: `linear-gradient(180deg, ${top} 0%, ${mid} 52%, ${bottom} 100%)`,
      }}
    >
      {/* Edit */}
      <div
        style={{
          ...abs(w - 6 - editWidth(p.locale), c.edit[1], editWidth(p.locale), c.edit[3]),
          borderRadius: c.edit[3] / 2,
          background: "rgba(255,255,255,0.12)",
          boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.25), 0 0 0 0.5px rgba(0,0,0,0.25)",
        }}
      >
        <Label x={editWidth(p.locale) / 2} cy={c.edit[3] / 2} size={13} weight={500} anchor="center" color="#F2F2F4">
          {textOf(T.edit, p.locale)}
        </Label>
      </div>
      {/* the glass avatar */}
      <div
        style={{
          ...abs(cx - c.avatarD / 2, c.avatarCy - c.avatarD / 2, c.avatarD, c.avatarD),
          borderRadius: "50%",
          background: "radial-gradient(circle at 50% 35%, rgba(255,255,255,0.14), rgba(255,255,255,0.04) 70%)",
          boxShadow:
            "inset 0 0 0 1.5px rgba(255,255,255,0.28), inset 0 -6px 14px rgba(255,255,255,0.10), 0 4px 18px rgba(0,0,0,0.18)",
        }}
      >
        <Label x={c.avatarD / 2} cy={c.avatarD / 2 + 1} size={56} weight={400} anchor="center" color="#EEEAF6">
          {initialsOf(contact)}
        </Label>
      </div>
      <Label x={cx} cy={c.nameCy} size={17} weight={700} anchor="center" color="#FFFFFF" maxWidth={w - 40}>
        {displayName(contact)}
      </Label>
      {(["message", "call", "video", "mail"] as CardAction[]).map((a, i) => (
        <Circle
          key={a}
          cx={cx + (i - 1.5) * c.actionPitch}
          cy={c.actionsCy}
          d={c.actionD}
          bg={s.hover === `card.${a}` ? "rgba(255,255,255,0.20)" : "rgba(255,255,255,0.12)"}
        >
          <ActionGlyph name={a} />
        </Circle>
      ))}
      {fields.length ? (
        <div
          style={{
            ...abs(c.boxX, y, c.boxW, fieldsH),
            borderRadius: 12,
            background: "rgba(255,255,255,0.07)",
          }}
        >
          {fields.map((f, i) => (
            <React.Fragment key={i}>
              {i > 0 ? (
                <div style={{ ...abs(14, i * c.fieldH, c.boxW - 28, 1), background: "rgba(255,255,255,0.08)" }} />
              ) : null}
              <Label x={14} cy={i * c.fieldH + 17} size={11} color="rgba(235,235,245,0.62)">
                {textOf(T[f.label], p.locale)}
              </Label>
              <Label x={14} cy={i * c.fieldH + 33} size={13} color="#F4F4F6" maxWidth={c.boxW - 70}>
                {f.value}
              </Label>
              <Circle cx={c.boxW - 26} cy={i * c.fieldH + 25} d={26} bg="rgba(255,255,255,0.12)">
                <ActionGlyph name={f.label === "email" ? "mail" : "call"} size={13} color="#E8E6F0" />
              </Circle>
            </React.Fragment>
          ))}
        </div>
      ) : null}
      {(() => {
        y += fieldsH + (fields.length ? c.boxGap : 0);
        return (
          <div
            style={{
              ...abs(c.boxX, y, c.boxW, Math.max(91, p.height - y - 6)),
              borderRadius: 12,
              background: "rgba(255,255,255,0.07)",
            }}
          >
            <Label x={14} cy={16} size={11} color="rgba(235,235,245,0.62)">
              {textOf(T.notes, p.locale)}
            </Label>
            {contact.note ? (
              <Label x={14} cy={34} size={13} color="#F4F4F6" maxWidth={c.boxW - 28}>
                {contact.note}
              </Label>
            ) : null}
          </div>
        );
      })()}
    </div>
  );
};

const SaveSheet: React.FC<{ p: Parsed; s: ContactsState }> = ({ p, s }) => {
  const g = sheetGeometry(p.locale, p.width);
  const [x, y, w, h] = g.sheet;
  const name = vcardName(p.me, p.total ?? p.contacts.length, p.locale);
  const rel = (b: Box): Box => [b[0] - x, b[1] - y, b[2], b[3]];
  const field = (b: Box, children?: React.ReactNode, focus = false) => (
    <div
      style={{
        ...abs(...rel(b)),
        borderRadius: 7,
        background: "#1E1E20",
        boxShadow: focus
          ? "0 0 0 3px rgba(76,136,201,0.75), inset 0 0 0 0.5px rgba(255,255,255,0.12)"
          : "inset 0 0.5px 1px rgba(0,0,0,0.4), 0 0 0 0.5px rgba(255,255,255,0.10)",
      }}
    >
      {children}
    </div>
  );
  const label = (text: string, b: Box) => (
    <Label x={g.labelRight - x} cy={b[1] - y + b[3] / 2} size={13} anchor="right" color="#B4B4B6">
      {text}
    </Label>
  );
  const button = (b: Box, text: string, blue: boolean, id: string) => (
    <div
      style={{
        ...abs(...rel(b)),
        borderRadius: 8,
        background: blue ? "#3E8EF5" : "#4A4A4C",
        boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.14)",
        filter: s.pressed === id ? `brightness(${1 - 0.2 * s.pressT})` : undefined,
      }}
    >
      <Label x={b[2] / 2} cy={b[3] / 2} size={13} weight={blue ? 500 : 400} anchor="center" color="#FFFFFF">
        {text}
      </Label>
    </div>
  );
  return (
    <div
      style={{
        ...abs(x, y - 10 * (1 - s.sheetT), w, h),
        opacity: s.sheetT,
        borderRadius: 16,
        background: "#262628",
        boxShadow: "0 0 0 0.5px rgba(0,0,0,0.8), inset 0 0 0 0.5px rgba(255,255,255,0.10), 0 18px 50px rgba(0,0,0,0.5)",
      }}
    >
      {label(textOf(T.saveAs, p.locale), g.name)}
      {field(
        g.name,
        <div style={{ ...abs(6, 4, Math.min(g.name[2] - 12, 300), 18), overflow: "hidden" }}>
          <span
            style={{
              fontSize: 13,
              lineHeight: "18px",
              color: "#FFFFFF",
              background: "#3F5F86",
              padding: "1px 1px",
              whiteSpace: "pre",
              WebkitFontSmoothing: "antialiased",
            }}
          >
            {name}
          </span>
        </div>,
        true,
      )}
      {label(textOf(T.tags, p.locale), g.tags)}
      {field(g.tags)}
      {label(textOf(T.where, p.locale), g.where)}
      <div
        style={{
          ...abs(...rel(g.where)),
          borderRadius: 7,
          background: "#3A3A3C",
          boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.12)",
        }}
      >
        <div style={{ position: "absolute", left: 8, top: 7 }}>
          <FolderIcon w={16} />
        </div>
        <Label x={29} cy={13} size={13} color="#EDEDED" maxWidth={g.where[2] - 52}>
          {finderText(p.folder, p.locale)}
        </Label>
        <div style={{ position: "absolute", right: 9, top: 4 }}>
          <UpDown />
        </div>
      </div>
      <div
        style={{
          ...abs(...rel(g.disclosure)),
          borderRadius: 7,
          background: "#3A3A3C",
          boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.12)",
        }}
      >
        <Chevron cx={13} cy={13} dir="down" size={10} weight={1.6} color="#E0E0E0" />
      </div>
      {button(g.cancel, textOf(T.cancel, p.locale), false, "sheet.cancel")}
      {button(g.save, textOf(T.saveButton, p.locale), true, "sheet.save")}
    </div>
  );
};

const Menus: React.FC<{ p: Parsed; s: ContactsState }> = ({ p, s }) => {
  const m = menuGeometry(p.locale, p.menuOrigin);
  const subIds = new Set(["vcard", "archive"]);
  const fileHighlight = s.menu === "export" || (s.highlight && subIds.has(s.highlight)) ? "export" : s.highlight;
  return (
    <>
      <MacMenu
        items={m.file}
        x={p.menuOrigin[0]}
        y={p.menuOrigin[1]}
        width={m.w}
        highlight={fileHighlight}
        t={s.menuT}
      />
      {s.menu === "export" ? (
        <MacMenu
          items={m.sub}
          x={m.subX}
          y={m.subY}
          width={m.subW}
          highlight={s.highlight && subIds.has(s.highlight) ? s.highlight : undefined}
          t={s.menuT}
        />
      ) : null}
    </>
  );
};

export const MacContacts: React.FC<MacContactsProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = macContactsSchema.parse(raw);
  const s = resolveContacts(toInput(p), frame);
  const px = paneX(p);
  return (
    <div style={{ position: "relative", width: p.width * p.scale, height: p.height * p.scale }}>
      <WindowFrame width={p.width} height={p.height} scale={p.scale} shadow={p.shadow} background={C.list}>
        <div style={{ position: "absolute", inset: 0, opacity: 1 - 0.4 * s.sheetT }}>
          <Card p={p} s={s} x={px} w={paneW(p)} />
          <List p={p} s={s} x={K.sidebarW} />
          <Sidebar p={p} s={s} />
          <TrafficLights active={p.active} />
          {/* behind a sheet only close greys out (the reference keeps minimise and zoom coloured) */}
          {p.active && s.sheetT >= 0.5 ? (
            <div style={{ ...abs(26 - 7, 26 - 7, 14, 14), borderRadius: "50%", background: "#48494B" }} />
          ) : null}
        </div>
        {s.sheetT > 0 ? (
          <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${0.18 * s.sheetT})` }} />
        ) : null}
        {s.sheetT > 0 ? <SaveSheet p={p} s={s} /> : null}
      </WindowFrame>
      {/* the menus hang from the desktop's menu bar, so they are drawn outside the window's clip */}
      {s.menuT > 0 ? (
        <div style={{ ...abs(0, 0, p.width, p.height), transform: `scale(${p.scale})`, transformOrigin: "0 0" }}>
          <Menus p={p} s={s} />
        </div>
      ) : null}
    </div>
  );
};
