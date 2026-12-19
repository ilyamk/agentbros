import React from "react";
import { useCurrentFrame } from "remotion";
import { z } from "zod";
import {
  Chevron,
  HelpButton,
  Label,
  Paragraph,
  PushButton,
  TrafficLights,
  WindowFrame,
  abs,
  type Box,
} from "./macos/kit";
import { MAC_LOCALES, grouped, textOf, type MacLocale } from "./macos/locale";
import { face, measure } from "./macos/text";
import { MAIL_LABELS, PROVIDERS, newMessages, statusLine } from "./mail/labels";
import { MailboxGlyph, ProviderMark, ToolGlyph } from "./mail/icons";
import {
  M,
  SC,
  alertBoxes,
  alertLayout,
  resolveMail,
  sheetBoxes,
  sheetFrame,
  sidebarLayout,
  type MailInput,
  type MailState,
} from "./mail/model";

/**
 * AppleMail: a pixel-faithful replica of macOS 26 Mail (dark) and its Add Account sheet, rebuilt at 1:1 from
 * 1x window captures dated 2026-12-19 (window 1022 x 617 pt).
 *
 * - The main window: Favorites (All Inboxes, Flagged, All Drafts, All Sent) with counts, Smart Mailboxes
 *   with the accounts, the download progress footer, the message list (sender, mailbox, time, subject,
 *   preview, unread dot) and "No Message Selected".
 * - The Add Account sheet (Mail ▸ Add Account…): the email field, Continue, "choose from a list.", then
 *   "or", "Choose your provider" and the provider list (iCloud, Microsoft Exchange, Google, yahoo!, Aol.,
 *   Other Mail Account), scrollable; and the alert Google shows ("…completing authentication in your
 *   web browser", Open Browser, Cancel). Behind a sheet the window dims, as in the references.
 * - `locale`: "en" or "ru": every label is macOS's own localisation (mail/labels.ts names each string's
 *   .loctable and key). Demo data only (Alex Morgan, example.com).
 * - Motion is a frame-pure `script` (30 fps): openSheet, type, showProviders, scroll, choose, alert,
 *   closeAlert, close, select, hover, press. `appleMailLayout(props, frame)` returns boxes with
 *   locale-independent names (mailbox.<id>, account.<id>, message.<i>, provider.<id>, sheet.cancel,
 *   alert.openBrowser…).
 * - Provider marks are styled text (and a CC0 cloud for iCloud), not the companies' logo files.
 */

const mailboxSchema = z.object({
  id: z.enum(["inboxes", "flagged", "drafts", "sent"]),
  count: z.number().int().min(0),
});
const accountSchema = z.object({
  id: z.string().describe("Locale-independent id: layout target account.<id>"),
  name: z.string(),
  count: z.number().int().min(0),
});
const messageSchema = z.object({
  sender: z.string(),
  account: z.string().describe("Account name after 'Inbox - '"),
  time: z.string(),
  subject: z.string(),
  preview: z.string().describe("Body preview (two lines at most)"),
  unread: z.boolean().default(true),
});

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");
const duration = z.number().min(1).optional().describe("Transition length in frames");

export const appleMailEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("openSheet"), at, duration }).describe("Mail ▸ Add Account…: the sheet drops in"),
  z
    .object({ type: z.literal("type"), at, duration, text: z.string() })
    .describe("Type into the email field (two frames a character by default)"),
  z
    .object({ type: z.literal("showProviders"), at, duration })
    .describe("Click 'choose from a list.': the sheet grows and shows the provider list"),
  z
    .object({ type: z.literal("scroll"), at, duration, to: z.number().min(0) })
    .describe(
      "Scroll the sheet's content to `to` points (39 shows the list as in the reference; the end shows Other Mail Account)",
    ),
  z
    .object({ type: z.literal("choose"), at, duration, provider: z.enum(PROVIDERS) })
    .describe("Click a provider row; Google raises its browser-authentication alert 6 frames later"),
  z.object({ type: z.literal("alert"), at, duration }).describe("Show the Google alert"),
  z.object({ type: z.literal("closeAlert"), at, duration }).describe("Dismiss the alert (Open Browser or Cancel)"),
  z.object({ type: z.literal("close"), at, duration }).describe("Close the sheet (Cancel)"),
  z
    .object({ type: z.literal("select"), at, duration, message: z.number().int().min(0) })
    .describe("Select a message row"),
  z
    .object({ type: z.literal("hover"), at, duration, target: z.string().nullable() })
    .describe("Hover highlight on a layout target; null clears"),
  z.object({ type: z.literal("press"), at, duration, target: z.string() }).describe("Momentary pressed button"),
]);

export const appleMailSchema = z.object({
  width: z.number().min(800).default(M.windowW).describe("Window width in points (reference: 1022)"),
  height: z.number().min(500).default(M.windowH).describe("Window height in points (reference: 617)"),
  scale: z.number().positive().default(1).describe("Uniform scale of the whole window"),
  shadow: z.boolean().default(true).describe("Draw the macOS window shadow"),
  active: z.boolean().default(true).describe("Key window: coloured traffic lights (grey behind a sheet regardless)"),
  locale: z.enum(MAC_LOCALES).default("en").describe("Interface language: en or ru (macOS's own strings)"),
  mailboxes: z
    .array(mailboxSchema)
    .default([
      { id: "inboxes", count: 128 },
      { id: "flagged", count: 12 },
      { id: "drafts", count: 3 },
      { id: "sent", count: 41 },
    ])
    .describe("Favorites with their counts"),
  accounts: z
    .array(accountSchema)
    .default([
      { id: "icloud", name: "iCloud", count: 4 },
      { id: "alex", name: "Alex Morgan", count: 96 },
      { id: "work", name: "Work", count: 28 },
    ])
    .describe("Accounts under Smart Mailboxes"),
  messages: z
    .array(messageSchema)
    .default([
      {
        sender: "Northwind Studio",
        account: "Alex Morgan",
        time: "10:34",
        subject: "Kick-off notes and next steps",
        preview: "Thanks for joining today. Attached are the notes from the call and the timeline we agreed on.",
        unread: true,
      },
      {
        sender: "Jordan Lee",
        account: "Work",
        time: "09:52",
        subject: "Design review on Thursday",
        preview: "Could we move the review to 3 pm? I would like to walk through the new onboarding screens.",
        unread: true,
      },
      {
        sender: "Calendar",
        account: "Alex Morgan",
        time: "09:10",
        subject: "Weekly sync moved to Friday",
        preview: "The weekly sync is now on Friday at 11:00. The video link stays the same.",
        unread: true,
      },
      {
        sender: "Taylor Kim",
        account: "Work",
        time: "08:41",
        subject: "Invoice #2042",
        preview: "Please find the invoice for November attached. Let me know if anything needs changing.",
        unread: true,
      },
      {
        sender: "Riverside Books",
        account: "Alex Morgan",
        time: "08:19",
        subject: "Your order has shipped",
        preview: "Good news: your order is on its way and should arrive within three working days.",
        unread: false,
      },
      {
        sender: "Sam Rivera",
        account: "iCloud",
        time: "Yesterday",
        subject: "Photos from the weekend",
        preview: "Here are the photos from Saturday. The ones by the lake came out great.",
        unread: false,
      },
      {
        sender: "Product Weekly",
        account: "Work",
        time: "Yesterday",
        subject: "Five ideas for better onboarding",
        preview: "This week: short tours, progressive disclosure and why empty states matter.",
        unread: false,
      },
    ])
    .describe("Message list, newest first"),
  totals: z
    .object({ messages: z.number().int(), unread: z.number().int() })
    .default({ messages: 129, unread: 86 })
    .describe("The list header's 'N messages, M unread'"),
  progress: z
    .object({ amount: z.number().min(0).max(1), newMessages: z.number().int().min(0) })
    .nullable()
    .default({ amount: 0.33, newMessages: 97 })
    .describe("The sidebar footer's download progress; null hides it"),
  sheet: z
    .enum(["none", "email", "providers", "alert"])
    .default("none")
    .describe("Sheet at frame 0: none, the email step, the provider list, or the list with the Google alert"),
  email: z.string().default("").describe("Text already in the email field"),
  // macOS shows its example address here (AccountsUISettings Localizable.loctable, EXAMPLE_EMAIL_ADDRESS, the same
  // in en and ru); tracked code holds no addresses, so a lesson passes it through walkthrough.json `data`.
  emailPlaceholder: z
    .string()
    .default("")
    .describe("Grey placeholder in the empty email field (macOS: its example address)"),
  scroll: z.number().min(0).optional().describe("Sheet content scroll at frame 0 (default: 39 with the provider list)"),
  selected: z.number().int().min(0).optional().describe("Selected message row"),
  hover: z.string().optional().describe("Initial hover target"),
  script: z.array(appleMailEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
});

export type AppleMailProps = z.input<typeof appleMailSchema>;
export const appleMailDefaults: z.output<typeof appleMailSchema> = appleMailSchema.parse({});
type Parsed = z.output<typeof appleMailSchema>;

const toInput = (p: Parsed): MailInput => ({
  width: p.width,
  height: p.height,
  sheet: p.sheet,
  email: p.email,
  scroll: p.scroll,
  selected: p.selected,
  script: p.script as MailInput["script"],
  hover: p.hover,
});

const C = {
  window: "#212123",
  sidebar: "#262829",
  edge: "#2E2F31",
  pill: "#353638",
  text: "#E6E6E6",
  secondary: "#8E8E8E",
  section: "#7C7C7E",
  divider: "#2B2B2D",
  rowSep: "#333335",
  unread: "#3B82F6",
  capsule: "#38393A",
  glyph: "#D8D8D8",
  sheet: "#212123",
  sheetFooter: "#232526",
  list: "#282828",
};

const MAILBOX_LABEL = {
  inboxes: MAIL_LABELS.allInboxes,
  flagged: MAIL_LABELS.flagged,
  drafts: MAIL_LABELS.allDrafts,
  sent: MAIL_LABELS.allSent,
} as const;
const MAILBOX_ICON = { inboxes: "inbox", flagged: "flag", drafts: "drafts", sent: "sent" } as const;

// ---------- layout ----------

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left at `frame`. Main window: window, close,
 * minimize, zoom, sidebarToggle, mailbox.<inboxes|flagged|drafts|sent>, account.<id>, message.<i>,
 * filter, more, compose, reply, replyAll, forward, archive, delete, junk, move, flag, search. With the
 * sheet: sheet, sheet.email, sheet.continue, sheet.chooseList (email step), provider.<icloud|exchange|
 * google|yahoo|aol|other> (list, only rows in view), sheet.help, sheet.cancel; with the alert: alert,
 * alert.openBrowser, alert.cancel. While a sheet is up only its boxes (and the alert's) are returned.
 */
export const appleMailLayout = (props: AppleMailProps = {}, frame = 0): Record<string, Box> => {
  const p = appleMailSchema.parse(props);
  const s = resolveMail(toInput(p), frame);
  const k = p.scale;
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box) => {
    out[name] = [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
  };
  put("window", [0, 0, p.width, p.height]);
  if (s.alertT > 0.5) {
    for (const [n, b] of Object.entries(alertBoxes(p.width, p.locale))) put(n, b);
    return out;
  }
  if (s.sheetT > 0.5) {
    const f = sheetFrame(s.listT);
    const top = f.top;
    const bottom = f.top + f.h - M.sheet.footerH;
    for (const [n, b] of Object.entries(sheetBoxes(s, p.width))) {
      if (n === "sheet" || n === "sheet.help" || n === "sheet.cancel") put(n, b);
      else {
        const t = Math.max(b[1], top);
        const e = Math.min(b[1] + b[3], bottom);
        if (e - t > 6) put(n, [b[0], t, b[2], e - t]);
      }
    }
    return out;
  }
  ["close", "minimize", "zoom"].forEach((n, i) => put(n, [19 + 23 * i, 19, 14, 14]));
  put("sidebarToggle", [M.toggle.cx - 18, M.toggle.cy - 18, 36, 36]);
  const side = sidebarLayout(p.mailboxes.length, p.accounts.length);
  p.mailboxes.forEach((m, i) => put(`mailbox.${m.id}`, [M.sidebar.pill.x, side.fav[i]! - 15.5, M.sidebar.pill.w, 31]));
  p.accounts.forEach((a, i) => put(`account.${a.id}`, [M.sidebar.pill.x, side.acc[i]! - 14, M.sidebar.pill.w, 28]));
  p.messages.forEach((_, i) => {
    const top = M.list.top + i * M.list.rowH;
    const h = Math.min(M.list.rowH, p.height - top);
    if (h > 6) put(`message.${i}`, [M.listX + 10, top, M.listW - 20, h]);
  });
  for (const [n, b] of Object.entries(toolbarBoxes(p.width))) put(n, b);
  return out;
};

const toolbarBoxes = (width: number): Record<string, Box> => {
  const t = M.toolbar;
  const dx = width - M.windowW;
  const y = t.cy - t.h / 2;
  const b = (x: number, w: number): Box => [x + dx, y, w, t.h];
  return {
    filter: b(t.filter[0], 36),
    more: b(t.filter[0] + 36, 36),
    compose: b(t.compose[0], t.compose[1]),
    reply: b(t.reply[0], 38),
    replyAll: b(t.reply[0] + 38, 38),
    forward: b(t.reply[0] + 76, 38),
    archive: b(t.archive[0], 37),
    delete: b(t.archive[0] + 37, 37),
    junk: b(t.archive[0] + 74, 37),
    move: b(t.move[0], t.move[1]),
    flag: b(t.flag[0], t.flag[1]),
    search: b(t.search[0], t.search[1]),
  };
};

// ---------- drawing ----------

const Capsule: React.FC<{ box: Box; children?: React.ReactNode }> = ({ box, children }) => (
  <div
    style={{
      ...abs(...box),
      borderRadius: box[3] / 2,
      background: C.capsule,
      boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.14), 0 0 0 0.5px rgba(0,0,0,0.5)",
    }}
  >
    {children}
  </div>
);

const Glyph: React.FC<{ cx: number; cy: number; children: React.ReactNode }> = ({ cx, cy, children }) => (
  <div style={{ position: "absolute", left: cx, top: cy, transform: "translate(-50%, -50%)", display: "flex" }}>
    {children}
  </div>
);

const Toolbar: React.FC<{ p: Parsed; s: MailState }> = ({ p }) => {
  const b = toolbarBoxes(p.width);
  const cy = M.toolbar.cy;
  const g = C.glyph;
  const t = M.toolbar;
  const dx = p.width - M.windowW;
  const capsule = (x: number, w: number) => <Capsule box={[x + dx, cy - t.h / 2, w, t.h]} />;
  const sep = (x: number) => <div style={{ ...abs(x + dx, cy - 11, 1, 22), background: "#555657" }} />;
  const centre = (box: Box) => box[0] + box[2] / 2;
  return (
    <>
      {/* the list's title */}
      <Label x={M.list.titleX} cy={M.list.titleCy} size={13} weight={700} color={C.text}>
        {textOf(MAIL_LABELS.allInboxes, p.locale)}
      </Label>
      <Label x={M.list.titleX} cy={M.list.subCy} size={11} color={C.secondary}>
        {statusLine(p.totals.messages, p.totals.unread, p.locale)}
      </Label>
      {capsule(t.filter[0], t.filter[1])}
      <Glyph cx={centre(b.filter!) + 1} cy={cy}>
        <ToolGlyph name="filter" color={g} />
      </Glyph>
      <Glyph cx={centre(b.more!) - 1} cy={cy}>
        <ToolGlyph name="more" color={g} />
      </Glyph>
      <div style={{ ...abs(542 + dx, cy - 13, 1, 26), background: "#3A3B3C" }} />
      {capsule(t.compose[0], t.compose[1])}
      <Glyph cx={centre(b.compose!)} cy={cy - 0.5}>
        <ToolGlyph name="compose" color={g} />
      </Glyph>
      {capsule(t.reply[0], t.reply[1])}
      {(["reply", "replyAll", "forward"] as const).map((n) => (
        <Glyph key={n} cx={centre(b[n]!)} cy={cy}>
          <ToolGlyph name={n} color={g} />
        </Glyph>
      ))}
      {sep(t.reply[0] + 38)}
      {sep(t.reply[0] + 76)}
      {capsule(t.archive[0], t.archive[1])}
      {(
        [
          ["archive", "archive"],
          ["delete", "trash"],
          ["junk", "junk"],
        ] as const
      ).map(([n, glyph]) => (
        <Glyph key={n} cx={centre(b[n]!)} cy={cy}>
          <ToolGlyph name={glyph} color={g} />
        </Glyph>
      ))}
      {sep(t.archive[0] + 37)}
      {sep(t.archive[0] + 74)}
      {capsule(t.move[0], t.move[1])}
      <Glyph cx={t.move[0] + dx + 17} cy={cy}>
        <ToolGlyph name="folder" color={g} />
      </Glyph>
      <Glyph cx={t.move[0] + dx + 36} cy={cy + 1}>
        <ToolGlyph name="chevron" color={g} size={16} />
      </Glyph>
      {capsule(t.flag[0], t.flag[1])}
      <Glyph cx={t.flag[0] + dx + 18} cy={cy}>
        <ToolGlyph name="flag" color={g} />
      </Glyph>
      {sep(t.flag[0] + 36)}
      <Glyph cx={t.flag[0] + dx + 53} cy={cy + 1}>
        <ToolGlyph name="chevron" color={g} size={16} />
      </Glyph>
      {capsule(t.search[0], t.search[1])}
      <Glyph cx={centre(b.search!)} cy={cy}>
        <ToolGlyph name="search" color={g} />
      </Glyph>
    </>
  );
};

const Sidebar: React.FC<{ p: Parsed; s: MailState }> = ({ p, s }) => {
  const side = sidebarLayout(p.mailboxes.length, p.accounts.length);
  const sb = M.sidebar;
  return (
    <>
      <div style={{ ...abs(0, 0, M.sidebarW - 1, p.height), background: C.sidebar }} />
      <div style={{ ...abs(M.sidebarW - 1, 0, 1, p.height), background: C.edge }} />
      <div
        style={{
          ...abs(M.toggle.cx - 18, M.toggle.cy - 18, 36, 36),
          borderRadius: "50%",
          background: C.capsule,
          boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.14), 0 0 0 0.5px rgba(0,0,0,0.5)",
        }}
      />
      <Glyph cx={M.toggle.cx} cy={M.toggle.cy}>
        <ToolGlyph name="sidebar" color={C.glyph} />
      </Glyph>
      <Label x={sb.headerX} cy={sb.favoritesCy} size={11} weight={700} color={C.section}>
        {textOf(MAIL_LABELS.favorites, p.locale)}
      </Label>
      {p.mailboxes.map((m, i) => {
        const cy = side.fav[i]!;
        const sel = i === 0;
        const hov = s.hover === `mailbox.${m.id}`;
        return (
          <React.Fragment key={m.id}>
            {sel || hov ? (
              <div
                style={{
                  ...abs(sb.pill.x, cy - sb.pill.h / 2, sb.pill.w, sb.pill.h),
                  borderRadius: sb.pill.r,
                  background: sel ? C.pill : "rgba(255,255,255,0.05)",
                }}
              />
            ) : null}
            <Chevron cx={sb.chevronCx} cy={cy} dir="right" size={8} weight={1.5} color="#9A9A9A" />
            <Glyph cx={sb.iconCx} cy={cy}>
              <MailboxGlyph kind={MAILBOX_ICON[m.id]} color="#C8C8C8" />
            </Glyph>
            <Label
              x={sb.textX}
              cy={cy}
              size={13}
              weight={sel ? 600 : 400}
              color={C.text}
              maxWidth={M.sidebar.countRight - M.sidebar.textX - 30}
            >
              {textOf(MAILBOX_LABEL[m.id], p.locale)}
            </Label>
            <Label x={sb.countRight} cy={cy} size={12} anchor="right" color={C.secondary}>
              {grouped(m.count, p.locale)}
            </Label>
          </React.Fragment>
        );
      })}
      <Label x={sb.headerX} cy={side.smartCy} size={11} weight={700} color={C.section}>
        {textOf(MAIL_LABELS.smartMailboxes, p.locale)}
      </Label>
      {p.accounts.map((a, i) => (
        <React.Fragment key={a.id}>
          <Label x={sb.headerX} cy={side.acc[i]!} size={11} weight={700} color={C.section} maxWidth={120}>
            {a.name}
          </Label>
          <Label x={sb.countRight} cy={side.acc[i]!} size={11} weight={700} anchor="right" color={C.section}>
            {grouped(a.count, p.locale)}
          </Label>
        </React.Fragment>
      ))}
      {p.progress ? (
        <>
          <div style={{ ...abs(28, p.height - 52.5, 152, 5), borderRadius: 2.5, background: "#3A3A3C" }} />
          <div
            style={{
              ...abs(28, p.height - 52.5, 152 * p.progress.amount, 5),
              borderRadius: 2.5,
              background: "#8E8E92",
            }}
          />
          <Label x={104} cy={p.height - 36} size={11} weight={500} anchor="center" color="#C8C8C8">
            {textOf(MAIL_LABELS.downloading, p.locale)}
          </Label>
          <Label x={104} cy={p.height - 22} size={11} anchor="center" color={C.secondary}>
            {newMessages(p.progress.newMessages, p.locale)}
          </Label>
        </>
      ) : null}
    </>
  );
};

const MessageList: React.FC<{ p: Parsed; s: MailState }> = ({ p, s }) => {
  const l = M.list;
  const inbox = textOf(MAIL_LABELS.inbox, p.locale);
  return (
    <div style={{ ...abs(M.listX, 0, M.listW, p.height), overflow: "hidden" }}>
      {p.messages.map((m, i) => {
        const top = l.top + i * l.rowH;
        const x = (v: number) => v - M.listX;
        const sel = s.selected === i;
        return (
          <React.Fragment key={i}>
            {sel ? (
              <div style={{ ...abs(10, top + 3, M.listW - 20, l.rowH - 6), borderRadius: 10, background: "#2F5FC8" }} />
            ) : null}
            {i > 0 && !sel && s.selected !== i - 1 ? (
              <div style={{ ...abs(x(l.textX), top, l.right - l.textX, 1), background: C.rowSep }} />
            ) : null}
            {m.unread ? (
              <div style={{ ...abs(x(l.dotCx) - 3.5, top + 13.5, 7, 7), borderRadius: "50%", background: C.unread }} />
            ) : null}
            <Label
              x={x(l.textX)}
              cy={top + 17}
              size={13}
              weight={700}
              color={C.text}
              maxWidth={l.right - l.textX - measure(`${inbox} - ${m.account}    ${m.time}`, face(11.5)) - 10}
            >
              {m.sender}
            </Label>
            <Label x={x(l.right)} cy={top + 17} size={11.5} anchor="right" color={C.secondary}>
              {`${inbox} - ${m.account}    ${m.time}`}
            </Label>
            <Label x={x(l.textX)} cy={top + 35} size={11.5} weight={500} color="#D2D2D2" maxWidth={l.right - l.textX}>
              {m.subject}
            </Label>
            <div
              style={{
                ...abs(x(l.textX), top + 43, l.right - l.textX, 32),
                fontSize: 11.5,
                lineHeight: "16px",
                color: C.secondary,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {m.preview}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

const Sheet: React.FC<{ p: Parsed; s: MailState }> = ({ p, s }) => {
  const f = sheetFrame(s.listT);
  const x0 = f.x + (p.width - M.windowW) / 2;
  const boxes = sheetBoxes(s, p.width);
  const loc: MacLocale = p.locale;
  const footTop = f.top + f.h - M.sheet.footerH;
  const viewH = f.h - M.sheet.footerH;
  const listOpacity = Math.max(0, (s.listT - 0.3) / 0.7);
  const hintOpacity = Math.max(0, 1 - s.listT * 2.5);
  const contentMax = SC.listTop + PROVIDERS.length * M.sheet.providerRowH + 21;
  const thumbH = (viewH / contentMax) * (viewH - 8);
  const thumbY = 4 + (s.scroll / Math.max(1, contentMax - viewH)) * (viewH - 8 - thumbH);
  const field = boxes["sheet.email"]!;
  const typed = s.email.length > 0;
  return (
    <div
      style={{
        ...abs(x0, f.top - 8 * (1 - s.sheetT), f.w, f.h),
        opacity: s.sheetT,
        borderRadius: 20,
        background: C.sheet,
        boxShadow:
          "0 0 0 0.5px rgba(0,0,0,0.8), inset 0 0 0 0.5px rgba(255,255,255,0.10), 0 18px 50px rgba(0,0,0,0.45)",
        overflow: "hidden",
      }}
    >
      {/* scrolling content */}
      <div style={{ ...abs(0, 0, f.w, viewH), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: -s.scroll, width: f.w, height: contentMax }}>
          <Label x={f.w / 2} cy={SC.titleCy} size={20} weight={700} anchor="center" color="#F0F0F0">
            {textOf(MAIL_LABELS.addAccountTitle, loc)}
          </Label>
          <Label x={30} cy={SC.enterCy} size={13} weight={600} color="#E8E8E8">
            {textOf(MAIL_LABELS.enterEmail, loc)}
          </Label>
          <div
            style={{
              ...abs(SC.field[0], SC.field[1], SC.field[2], SC.field[3]),
              borderRadius: 10,
              background: "#28282A",
              boxShadow: "0 0 0 2.5px #2D5FC4, inset 0 0 0 1px rgba(80,120,220,0.5)",
            }}
          >
            <Label x={9} cy={SC.field[3] / 2} size={15} color={typed ? "#EDEDED" : "#7E7E80"}>
              {typed ? s.email : p.emailPlaceholder}
            </Label>
            {s.caret && s.sheetT > 0.9 && s.alertT < 0.1 ? (
              <div
                style={{
                  ...abs(9 + (typed ? textWidthApprox(s.email) : 0), 9, 1.5, 19),
                  background: "#5B8FF0",
                }}
              />
            ) : null}
          </div>
          <PushButton
            box={[SC.continueBtn[0], SC.continueBtn[1], SC.continueBtn[2], SC.continueBtn[3]]}
            label={textOf(MAIL_LABELS.continue, loc)}
            disabled={!typed}
            tone={typed ? "blue" : "grey"}
          />
          <div style={{ opacity: hintOpacity }}>
            <Paragraph
              x={30}
              top={SC.hintTop}
              width={loc === "ru" ? 330 : 300}
              size={12}
              lineHeight={14}
              color="#A8A8AA"
            >
              {textOf(MAIL_LABELS.signInLead, loc)
                .split("\n")
                .map((part, i) => (
                  <React.Fragment key={i}>
                    {i > 0 ? <br /> : null}
                    {part}
                  </React.Fragment>
                ))}
              <span style={{ color: "#4C8DF6" }}>{textOf(MAIL_LABELS.signInLink, loc)}</span>
              {textOf(MAIL_LABELS.signInTail, loc)}
            </Paragraph>
          </div>
          <div style={{ opacity: listOpacity }}>
            <div style={{ ...abs(30, SC.orCy, f.w / 2 - 50, 1), background: "#3A3A3C" }} />
            <div style={{ ...abs(f.w / 2 + 20, SC.orCy, f.w / 2 - 50, 1), background: "#3A3A3C" }} />
            <Label x={f.w / 2} cy={SC.orCy} size={13} weight={600} anchor="center" color="#D0D0D0">
              {textOf(MAIL_LABELS.or, loc)}
            </Label>
            <Label x={30} cy={SC.chooseCy} size={13} weight={600} color="#E8E8E8">
              {textOf(MAIL_LABELS.chooseProvider, loc)}
            </Label>
            <div
              style={{
                ...abs(20, SC.listTop, 430, PROVIDERS.length * M.sheet.providerRowH),
                borderRadius: 10,
                background: C.list,
              }}
            />
            {PROVIDERS.map((pr, i) => {
              const top = SC.listTop + i * M.sheet.providerRowH;
              const hot = s.alertT > 0 ? 0 : s.chosen === pr ? s.chosenT : s.hover === `provider.${pr}` ? 0.5 : 0;
              return (
                <React.Fragment key={pr}>
                  {hot > 0 ? (
                    <div
                      style={{
                        ...abs(24, top + 3, 422, M.sheet.providerRowH - 6),
                        borderRadius: 8,
                        background: `rgba(255,255,255,${0.07 * hot})`,
                      }}
                    />
                  ) : null}
                  {i > 0 ? <div style={{ ...abs(30, top, 410, 1), background: "#353537" }} /> : null}
                  <ProviderMark
                    provider={pr}
                    x={35}
                    cy={top + M.sheet.providerRowH / 2}
                    label={textOf(MAIL_LABELS.otherMail, loc)}
                  />
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
      {s.listT > 0.05 ? (
        <div
          style={{
            ...abs(f.w - 9, thumbY, 5, thumbH),
            borderRadius: 2.5,
            background: "#9A9A9A",
            opacity: listOpacity * 0.9,
          }}
        />
      ) : null}
      {/* footer */}
      <div style={{ ...abs(0, footTop - f.top, f.w, M.sheet.footerH), background: C.sheetFooter }}>
        <div style={{ ...abs(0, 0, f.w, 1), background: "#323435" }} />
        <HelpButton cx={32} cy={33} />
        <PushButton
          box={[f.w - 21 - 65, 21, 65, 24]}
          label={textOf(MAIL_LABELS.cancel, loc)}
          pressed={s.pressed === "sheet.cancel" ? s.pressT : 0}
        />
      </div>
      {s.alertT > 0 ? <div style={{ ...abs(0, 0, f.w, f.h), background: `rgba(0,0,0,${0.13 * s.alertT})` }} /> : null}
    </div>
  );
};

/** Caret offset: measured in the browser, an average advance in node (the layout does not use it). */
const textWidthApprox = (text: string) => {
  if (typeof document === "undefined") return text.length * 8.4;
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return text.length * 8.4;
  c.font = `15px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
  return c.measureText(text).width;
};

const Alert: React.FC<{ p: Parsed; s: MailState }> = ({ p, s }) => {
  const b = alertBoxes(p.width, p.locale);
  const a = alertLayout(p.locale);
  const [x, y, w, h] = b.alert!;
  const scale = 0.94 + 0.06 * s.alertT;
  const lines = (list: string[], top: number, weight: number, color: string) =>
    list.map((line, i) => (
      <Label key={i} x={22} cy={top + 8 + i * 16} size={13} weight={weight} color={color}>
        {line}
      </Label>
    ));
  return (
    <div
      style={{
        ...abs(x, y, w, h),
        opacity: s.alertT,
        transform: `scale(${scale})`,
        borderRadius: 20,
        background: "#141414",
        boxShadow: "0 0 0 0.5px rgba(255,255,255,0.12), 0 16px 40px rgba(0,0,0,0.55)",
      }}
    >
      {lines(a.title, a.titleTop, 700, "#E8E8E8")}
      {lines(a.body, a.bodyTop, 400, "#D0D0D0")}
      <PushButton
        box={[16, a.openTop, w - 32, 28]}
        label={textOf(MAIL_LABELS.openBrowser, p.locale)}
        tone="alert"
        radius={14}
        hover={s.hover === "alert.openBrowser"}
        pressed={s.pressed === "alert.openBrowser" ? s.pressT : 0}
      />
      <PushButton
        box={[16, a.cancelTop, w - 32, 28]}
        label={textOf(MAIL_LABELS.cancel, p.locale)}
        tone="alert"
        radius={14}
        hover={s.hover === "alert.cancel"}
        pressed={s.pressed === "alert.cancel" ? s.pressT : 0}
      />
    </div>
  );
};

export const AppleMail: React.FC<AppleMailProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = appleMailSchema.parse(raw);
  const s = resolveMail(toInput(p), frame);
  const detailX = M.listX + M.listW + (p.width - M.windowW);
  return (
    <WindowFrame width={p.width} height={p.height} scale={p.scale} shadow={p.shadow} background={C.window}>
      {/* behind a sheet the window turns inactive (content fades) and dims, as in the references */}
      <div style={{ position: "absolute", inset: 0, opacity: 1 - 0.45 * s.sheetT }}>
        <MessageList p={p} s={s} />
        <div style={{ ...abs(detailX, 0, 1, p.height), background: C.divider }} />
        <Label
          x={(detailX + p.width) / 2}
          cy={p.height / 2}
          size={25}
          anchor="center"
          color="#5E5E60"
          style={{ letterSpacing: 0.2 }}
        >
          {textOf(MAIL_LABELS.noMessage, p.locale)}
        </Label>
        <Sidebar p={p} s={s} />
        <Toolbar p={p} s={s} />
        <TrafficLights active={p.active && s.sheetT < 0.5} />
      </div>
      {s.sheetT > 0 ? (
        <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${0.2 * s.sheetT})` }} />
      ) : null}
      {s.sheetT > 0 ? <Sheet p={p} s={s} /> : null}
      {s.alertT > 0 ? <Alert p={p} s={s} /> : null}
    </WindowFrame>
  );
};
