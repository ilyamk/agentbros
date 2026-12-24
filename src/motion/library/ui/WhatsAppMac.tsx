import React from "react";
import { useCurrentFrame } from "remotion";
import { z } from "zod";
import { Chevron, Label, SYSTEM_FONT, TrafficLights, WindowFrame, abs, type Box } from "./macos/kit";
import { MAC_LOCALES, textOf } from "./macos/locale";
import { face, measure } from "./macos/text";
import { Dots, EmptyMark, Glyph, Ticks, Wallpaper } from "./whatsapp/icons";
import { WA_LABELS as T, versionLine } from "./whatsapp/labels";
import {
  NAV,
  W,
  bubbleBoxes,
  resolveWhatsApp,
  rowBoxes,
  type Bubble,
  type WaChat,
  type WhatsAppEvent,
  type WhatsAppState,
} from "./whatsapp/model";

/**
 * WhatsAppMac: a pixel-faithful replica of WhatsApp for Mac 26.49.75 in dark mode, rebuilt at 1:1 from window captures
 * dated 2026-12-24 (window 1200 x 800 pt).
 *
 * - The sidebar (Chats with its count, Updates, Communities, Calls, Starred, the account), the chat list (a community,
 *   people and groups with initials avatars, previews, ticks, times), the empty pane, and an open chat: header, the
 *   doodle wallpaper, bubbles with times and ticks, the composer.
 * - `locale`: "en" or "ru": WhatsApp's own strings (whatsapp/labels.ts).
 * - Motion is a frame-pure `script` (30 fps): open, type, send, receive, read, hover, press.
 *   `whatsAppMacLayout(props, frame)` returns boxes with locale-independent names.
 * - Demo data only: invented names, initials for avatars. The wallpaper is this library's own drawing in the
 *   reference's density. An unread person's green time and badge follow the community row's; the reference had none.
 */

const COLORS = ["teal", "blue", "violet", "rose", "amber", "slate"] as const;
const FILL: Record<string, string> = {
  teal: "#1F6F63",
  blue: "#2F5F8F",
  violet: "#5B4A8C",
  rose: "#8C4560",
  amber: "#8A6428",
  slate: "#4A5560",
};

const messageSchema = z.object({
  from: z.enum(["me", "them"]),
  text: z.string(),
  time: z.string(),
  read: z.boolean().default(true).describe("Outgoing: blue ticks"),
  sender: z.string().optional().describe("Group chats: the sender's name above the text"),
});

const chatSchema = z.object({
  id: z.string().describe("Locale-independent id: layout target chat.<id>"),
  name: z.string(),
  kind: z.enum(["user", "group", "community"]).default("user"),
  preview: z.string().default(""),
  time: z.string().default(""),
  unread: z.number().int().min(0).default(0),
  sent: z.enum(["none", "sent", "read"]).default("none").describe("Last message is yours: grey or blue ticks"),
  color: z.enum(COLORS).default("teal"),
  messages: z.array(messageSchema).default([]),
});

/** Demo chats only: invented names, no photos. */
const DEMO_CHATS: z.input<typeof chatSchema>[] = [
  {
    id: "club",
    name: "Riverside Tennis Club",
    kind: "community",
    preview: "Sunday doubles, Beginners, Court news",
    unread: 12,
  },
  {
    id: "jordan",
    name: "Jordan Lee",
    preview: "Great, see you there",
    time: "Yesterday",
    sent: "read",
    color: "blue",
    messages: [
      { from: "them", text: "Hi! Are we still on for Thursday?", time: "10:03" },
      { from: "me", text: "Yes, 11:00 at the studio", time: "10:12" },
      { from: "them", text: "Perfect. I will bring the printed layouts and the updated budget.", time: "10:14" },
      { from: "me", text: "Great, see you there", time: "10:15" },
    ],
  },
  { id: "taylor", name: "Taylor Kim", preview: "Thanks for the photos!", time: "Sunday", color: "rose" },
  { id: "sam", name: "Sam Rivera", preview: "And you?", time: "Sunday", sent: "read", color: "violet" },
  {
    id: "design",
    name: "Design Team",
    kind: "group",
    preview: "Casey: The mockups are ready for review",
    time: "Sunday",
    color: "teal",
  },
  { id: "books", name: "Riverside Books", preview: "Your order is ready to collect", time: "Saturday", color: "amber" },
  { id: "casey", name: "Casey Brooks", preview: "The tickets are booked", time: "12/17/26", color: "slate" },
  { id: "morgan", name: "Robin Morgan", preview: "ok, talk tomorrow", time: "12/12/26", sent: "sent", color: "blue" },
  { id: "garden", name: "Green Lane Florist", preview: "Yes, it is ready", time: "12/11/26", color: "teal" },
  { id: "drew", name: "Drew Parker", preview: "how was the trip?", time: "12/8/26", color: "rose" },
];

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");

export const whatsAppMacEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("open"), at, chat: z.string() }).describe("Open a chat by id; its unread count clears"),
  z
    .object({ type: z.literal("type"), at, text: z.string(), duration: z.number().min(1).optional() })
    .describe("Type `text` into the composer"),
  z
    .object({ type: z.literal("send"), at, time: z.string().optional() })
    .describe("Send the draft: a green bubble with grey ticks"),
  z
    .object({
      type: z.literal("receive"),
      at,
      text: z.string(),
      time: z.string().optional(),
      chat: z.string().optional(),
    })
    .describe("A message arrives in `chat` (default: the open one)"),
  z.object({ type: z.literal("read"), at }).describe("Your messages in the open chat turn to blue ticks"),
  z.object({ type: z.literal("hover"), at, target: z.string().nullable() }).describe("Hover a target; null clears"),
  z.object({ type: z.literal("press"), at, target: z.string() }).describe("Momentary pressed state"),
]);

export const whatsAppMacSchema = z.object({
  width: z.number().min(860).default(W.windowW).describe("Window width in points (reference: 1200)"),
  height: z.number().min(520).default(W.windowH).describe("Window height in points (reference: 800)"),
  scale: z.number().positive().default(1).describe("Uniform scale of the whole window"),
  shadow: z.boolean().default(true).describe("Draw the macOS window shadow"),
  active: z.boolean().default(true).describe("Key window: coloured traffic lights"),
  locale: z.enum(MAC_LOCALES).default("en").describe("Interface language: en or ru (WhatsApp's own strings)"),
  nav: z
    .enum(["chats", "updates", "communities", "calls", "starred"])
    .default("chats")
    .describe("Selected sidebar row"),
  account: z.string().optional().describe("Name in the account row (default: You / Вы, as the app shows it)"),
  navCount: z.number().int().min(0).default(5).describe("Unread chats, beside Chats"),
  chats: z.array(chatSchema).default(() => DEMO_CHATS.map((c) => chatSchema.parse(c))),
  chat: z.string().optional().describe("Open chat id at frame 0; none: the empty pane with the logo"),
  contactHint: z.boolean().default(false).describe("The header's 'Click for contact info', shown just after opening"),
  now: z.string().default("11:00").describe("Time on messages sent or received by the script"),
  version: z.string().default("2.26.49.75").describe("Version under the logo"),
  hover: z.string().optional().describe("Initial hover target"),
  script: z.array(whatsAppMacEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
});

export type WhatsAppMacProps = z.input<typeof whatsAppMacSchema>;
export const whatsAppMacDefaults: z.output<typeof whatsAppMacSchema> = whatsAppMacSchema.parse({});
type Parsed = z.output<typeof whatsAppMacSchema>;

const stateAt = (p: Parsed, frame: number) =>
  resolveWhatsApp(
    { chats: p.chats as WaChat[], chat: p.chat, now: p.now, hover: p.hover, script: p.script as WhatsAppEvent[] },
    frame,
  );

const C = {
  sidebar: "#242527",
  navSel: "#38393B",
  list: "#1E1E1E",
  pane: "#0A0A0A",
  bar: "#0E0E10",
  field: "#323232",
  text: "#F5F5F5",
  nav: "#A4A5A7",
  grey: "#919191",
  sep: "#303030",
  sel: "#353535",
  green: "#58C167",
  link: "#5DC169",
  inBubble: "#242625",
  outBubble: "#264B39",
};

const fieldBox = (p: Parsed): Box => {
  const c = W.composer;
  return [c.fieldX, p.height - 54, p.width - 50 - c.fieldX, c.fieldH];
};
const actionBox = (p: Parsed): Box => [p.width - 41, p.height - 48, W.composer.micD, W.composer.micD];

// ---------- layout ----------

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left at `frame`: window, close, minimize, zoom,
 * sidebar.<chats|updates|communities|calls|starred>, account, list.menu, newChat, search, chat.<id>; with a chat open
 * header, header.video, header.call, header.menu, message.<n>, composer, composer.emoji, attach, send (the microphone
 * until something is typed).
 */
export const whatsAppMacLayout = (props: WhatsAppMacProps = {}, frame = 0): Record<string, Box> => {
  const p = whatsAppMacSchema.parse(props);
  const s = stateAt(p, frame);
  const boxes: Record<string, Box> = {
    window: [0, 0, p.width, p.height],
    close: [9, 9, 14, 14],
    minimize: [32, 9, 14, 14],
    zoom: [55, 9, 14, 14],
    account: [8, p.height - 36, 60, 28],
    "list.menu": [230, 10, 36, 36],
    newChat: [549, 10, 36, 36],
    search: W.search,
  };
  for (const n of NAV) boxes[`sidebar.${n.id}`] = [W.nav.x, n.cy - W.nav.h / 2, W.nav.w, W.nav.h];
  rowBoxes(p.chats as WaChat[]).forEach((box, i) => {
    if (box[1] + box[3] <= p.height) boxes[`chat.${p.chats[i]!.id}`] = box;
  });
  if (s.chat) {
    boxes.header = [W.header.avatarCx - 18, 10, 180, 36];
    boxes["header.video"] = [p.width - 126, 14, 28, 28];
    boxes["header.call"] = [p.width - 84, 14, 28, 28];
    boxes["header.menu"] = [p.width - 42, 14, 28, 28];
    boxes.composer = fieldBox(p);
    boxes["composer.emoji"] = [p.width - 82, p.height - 44, 24, 24];
    boxes.attach = [610, p.height - 44, 24, 24];
    boxes.send = actionBox(p);
    for (const b of bubbleBoxes(s.messages[s.chat] ?? [], p.width, p.height)) boxes[`message.${b.index}`] = b.box;
  }
  return boxes;
};

// ---------- drawing ----------

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => Array.from(w)[0] ?? "")
    .filter((c) => /\p{L}|\p{N}/u.test(c))
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase();

const Avatar: React.FC<{ chat: WaChat; cx: number; cy: number; d: number }> = ({ chat, cx, cy, d }) => (
  <div style={{ ...abs(cx - d / 2, cy - d / 2, d, d), borderRadius: "50%", background: FILL[chat.color] }}>
    <Label x={d / 2} cy={d / 2} size={d * 0.37} weight={500} anchor="center" color="#FFFFFF">
      {initialsOf(chat.name)}
    </Label>
  </div>
);

const Sidebar: React.FC<{ p: Parsed; s: WhatsAppState }> = ({ p, s }) => (
  <>
    <div style={{ ...abs(0, 0, W.sidebarW, p.height), background: C.sidebar }} />
    {NAV.map((n) => {
      const sel = p.nav === n.id;
      const lit = sel || s.hover === `sidebar.${n.id}`;
      return (
        <React.Fragment key={n.id}>
          {lit ? (
            <div
              style={{
                ...abs(W.nav.x, n.cy - W.nav.h / 2, W.nav.w, W.nav.h),
                borderRadius: 8,
                background: sel ? C.navSel : "#2D2E30",
              }}
            />
          ) : null}
          <Glyph
            name={n.id}
            cx={W.nav.iconCx}
            cy={n.cy}
            size={n.id === "communities" || n.id === "chats" ? 25 : 22}
            color={C.nav}
          />
          <Label x={W.nav.textX} cy={n.cy} size={13} color={sel ? "#C4C5C7" : C.nav}>
            {textOf(T[n.id], p.locale)}
          </Label>
          {n.id === "chats" && p.navCount > 0 ? (
            <Label x={W.nav.countX} cy={n.cy} size={13} anchor="right" color={C.nav}>
              {p.navCount}
            </Label>
          ) : null}
        </React.Fragment>
      );
    })}
    <Label x={20} cy={195} size={11} weight={600} color={C.nav}>
      {textOf(T.more, p.locale)}
    </Label>
    <Chevron cx={198} cy={195.5} dir="down" size={8} color={C.nav} />
    <Label x={20} cy={269} size={11} weight={600} color={C.nav}>
      {textOf(T.communities, p.locale)}
    </Label>
    <Chevron cx={198} cy={269} dir="right" size={8} color={C.nav} />
    <div style={{ ...abs(8, p.height - 36, 28, 28), borderRadius: "50%", background: "#3B1628" }} />
    <svg viewBox="0 0 24 24" style={abs(13, p.height - 31, 18, 18)} fill="#E8729C">
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.8 19.2c0-3.6 3-5.4 7.2-5.4s7.2 1.8 7.2 5.4z" />
    </svg>
    <div
      style={{
        ...abs(28, p.height - 16, 8, 8),
        borderRadius: "50%",
        background: "#3FA35A",
        boxShadow: `0 0 0 1.5px ${C.sidebar}`,
      }}
    />
    <Label x={44} cy={p.height - 22} size={13} weight={700} color="#E8E8E9" maxWidth={130}>
      {p.account ?? textOf(T.you, p.locale)}
    </Label>
    <Dots cx={198} cy={p.height - 22} color="#C4C5C7" gap={4.6} r={1.2} />
  </>
);

const Round: React.FC<{ cx: number; fill: string; lit: boolean; children: React.ReactNode }> = ({
  cx,
  fill,
  lit,
  children,
}) => (
  <div
    style={{
      ...abs(cx - 18, 10, 36, 36),
      borderRadius: "50%",
      background: fill,
      boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.14), 0 0 0 0.5px rgba(0,0,0,0.35)",
      filter: lit ? "brightness(1.15)" : undefined,
    }}
  >
    {children}
  </div>
);

const Row: React.FC<{ chat: WaChat; box: Box; p: Parsed; s: WhatsAppState; quiet: boolean }> = ({
  chat,
  box: [x, y, w, h],
  p,
  s,
  quiet,
}) => {
  const r = W.rows;
  const selected = s.chat === chat.id;
  const unread = s.unread[chat.id] ?? 0;
  const thread = s.messages[chat.id] ?? [];
  const last = thread[thread.length - 1];
  const live = last && last.at >= 0 ? last : undefined;
  const preview = live ? live.text.replace(/\n/g, " ") : chat.preview;
  const time = live ? live.time : chat.time;
  const sent = live ? (live.from === "me" ? (live.read ? "read" : "sent") : "none") : chat.sent;
  const community = chat.kind === "community";
  const badge = unread > 0 ? String(unread) : "";
  const badgeW = community ? measure(badge, face(13)) + 18 : Math.max(18, measure(badge, face(12, 500)) + 10);
  const top = y + (community ? 19 : 25);
  const second = y + (community ? 39 : 45.5);
  return (
    <>
      {selected || s.hover === `chat.${chat.id}` ? (
        <div style={{ ...abs(x, y, w, h), borderRadius: 7, background: selected ? C.sel : "#272727" }} />
      ) : null}
      {community ? (
        <>
          <svg viewBox="0 0 12 34" style={abs(233, y + 23, 12, 34)}>
            <path d="M5 4C1 11 1 22 5 30l1.5-1V5z" fill="#4C4C4C" />
            <path d="M11 1C5.5 10 5.5 24 11 33z" fill="#6A6A6A" />
          </svg>
          <div style={{ ...abs(246, y + 18, 44, 44), borderRadius: 11, background: "#252349" }} />
          <Glyph name="group" cx={268} cy={y + 40} size={24} color="#9A8CF0" />
        </>
      ) : (
        <Avatar chat={chat} cx={r.avatarCx} cy={y + h / 2} d={r.avatar} />
      )}
      <Label
        x={r.textX + (community ? 3 : 0)}
        cy={top}
        size={13.5}
        weight={700}
        color={C.text}
        maxWidth={r.right - r.textX - (community ? badgeW : measure(time, face(13))) - 10}
      >
        {chat.name}
      </Label>
      {community ? null : (
        <Label x={r.right} cy={top} size={13} anchor="right" color={unread ? C.link : C.grey}>
          {time}
        </Label>
      )}
      {sent !== "none" ? <Ticks x={r.textX} cy={second} read={sent === "read"} /> : null}
      <Label
        x={r.textX + (sent !== "none" ? 20 : 0)}
        cy={second}
        size={13}
        color={C.grey}
        maxWidth={r.right - r.textX - (sent !== "none" ? 20 : 0) - (unread && !community ? badgeW + 8 : 0)}
      >
        {preview}
      </Label>
      {badge ? (
        <div
          style={{
            ...abs(r.right - badgeW, (community ? top : second) - 9, badgeW, 18),
            borderRadius: 9,
            background: C.link,
          }}
        >
          <Label
            x={community ? 5 : badgeW / 2}
            cy={9}
            size={community ? 13 : 12}
            weight={community ? 400 : 500}
            anchor={community ? "left" : "center"}
            color="#0B2412"
          >
            {badge}
          </Label>
          {community ? <Chevron cx={badgeW - 7} cy={9} dir="right" size={7.5} color="#0B2412" weight={1.3} /> : null}
        </div>
      ) : null}
      {quiet ? null : <div style={{ ...abs(r.textX, y + h - 1, r.right - r.textX, 1), background: C.sep }} />}
    </>
  );
};

const List: React.FC<{ p: Parsed; s: WhatsAppState }> = ({ p, s }) => {
  const chats = p.chats as WaChat[];
  const boxes = rowBoxes(chats);
  const lit = (i: number) => {
    const id = chats[i]?.id;
    return id !== undefined && (s.chat === id || s.hover === `chat.${id}`);
  };
  return (
    <>
      <div style={{ ...abs(W.sidebarW, 0, W.listW, p.height), background: C.list }} />
      {boxes.map((box, i) =>
        box[1] < p.height ? (
          <Row key={chats[i]!.id} chat={chats[i]!} box={box} p={p} s={s} quiet={lit(i) || lit(i + 1)} />
        ) : null,
      )}
      <Round cx={248} fill="#323232" lit={s.hover === "list.menu"}>
        <Dots cx={18} cy={18} color="#E6E6E6" gap={5.8} r={1.35} />
      </Round>
      <Label x={407} cy={28} size={13} weight={700} anchor="center" color={C.text}>
        {textOf(T.chats, p.locale)}
      </Label>
      <Round cx={567} fill="#4A4A4C" lit={s.hover === "newChat"}>
        <Glyph name="plus" cx={18} cy={18} size={18} color="#141414" weight={1.9} />
      </Round>
      <div style={{ ...abs(...W.search), borderRadius: 18, background: C.field }}>
        <Glyph name="search" cx={21} cy={18} size={16} color="#A6A6A6" weight={1.7} />
        <Label x={35} cy={18} size={13} color="#A0A0A0">
          {textOf(T.search, p.locale)}
        </Label>
      </div>
      <div style={{ ...abs(W.paneX - 1, 0, 1, p.height), background: "#2D2D2D" }} />
    </>
  );
};

const EmptyPane: React.FC<{ p: Parsed }> = ({ p }) => {
  const cx = (W.paneX + p.width) / 2;
  const cy = p.height / 2;
  return (
    <>
      <EmptyMark cx={cx} cy={cy - 34} size={54} color="#8E8E8E" />
      <Label x={cx} cy={cy + 25} size={34} weight={700} anchor="center" color="#8E8E8E" letterSpacing={-0.5}>
        WhatsApp
      </Label>
      <Label x={cx} cy={cy + 53.5} size={10} anchor="center" color="#8E8E8E">
        {versionLine(p.version, p.locale)}
      </Label>
      <div
        style={{
          ...abs(W.paneX, p.height - 48, p.width - W.paneX, 18),
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: SYSTEM_FONT,
          fontSize: 10,
          color: "#8E8E8E",
          whiteSpace: "pre",
          WebkitFontSmoothing: "antialiased",
        }}
      >
        <div style={{ position: "relative", width: 18, height: 14 }}>
          <Glyph name="lock" cx={6} cy={6.5} size={13} color="#8E8E8E" />
        </div>
        {textOf(T.encryptedLead, p.locale)}
        <span style={{ color: C.link, fontWeight: 600 }}>{textOf(T.encryptedLink, p.locale)}</span>
      </div>
    </>
  );
};

const BubbleView: React.FC<{ b: Bubble; frame: number }> = ({ b, frame }) => {
  const [x, y, w, h] = b.box;
  const me = b.message.from === "me";
  const fill = me ? C.outBubble : C.inBubble;
  const g = W.bubble;
  const age = frame - b.message.at;
  const t = Math.min(1, Math.max(0, age / 6));
  const shift = b.message.at < 0 ? 0 : (1 - t) * (1 - t) * 14;
  const senderH = b.message.sender ? g.lineH : 0;
  return (
    <div style={{ ...abs(x, y + shift, w, h), opacity: b.message.at < 0 ? 1 : t }}>
      {b.tail ? (
        <svg viewBox="0 0 12 12" style={{ ...abs(me ? w - 7 : -5, h - 12, 12, 12) }}>
          <path
            d={me ? "M0 0h7c0 6 1.5 9.5 5 11.5C7 12 2.5 11 0 7z" : "M12 0H5c0 6-1.5 9.5-5 11.5C5 12 9.5 11 12 7z"}
            fill={fill}
          />
        </svg>
      ) : null}
      <div style={{ ...abs(0, 0, w, h), borderRadius: Math.min(11, h / 2), background: fill }} />
      {b.message.sender ? (
        <Label x={g.padX} cy={g.padY + g.lineH / 2 - 0.5} size={g.size} weight={600} color="#7FB6E8">
          {b.message.sender}
        </Label>
      ) : null}
      {b.lines.map((line, i) => (
        <Label key={i} x={g.padX} cy={g.padY + senderH + (i + 0.5) * g.lineH - 0.5} size={g.size} color="#F3F4F3">
          {line}
        </Label>
      ))}
      <Label x={w - g.padX - (me ? 18 : 0)} cy={h - 11.5} size={11} anchor="right" color={me ? "#9FB3A8" : "#98999A"}>
        {b.message.time}
      </Label>
      {me ? <Ticks x={w - g.padX - 14.5} cy={h - 11.5} read={b.message.read !== false} /> : null}
    </div>
  );
};

const ChatPane: React.FC<{ p: Parsed; s: WhatsAppState; frame: number }> = ({ p, s, frame }) => {
  const chat = (p.chats as WaChat[]).find((c) => c.id === s.chat)!;
  const bubbles = bubbleBoxes(s.messages[chat.id] ?? [], p.width, p.height);
  const [fx, fy, fw, fh] = fieldBox(p);
  const [ax, ay, ad] = actionBox(p);
  const hint = textOf(chat.kind === "group" ? T.groupInfo : T.contactInfo, p.locale);
  // A long draft keeps its end in view, as a one-line field does.
  const room = fw - 48;
  const over = Math.max(0, measure(s.draft, face(13)) - room);
  const caret = frame % 32 < 18 || Boolean(s.draft);
  return (
    <>
      <div style={{ ...abs(W.paneX, 0, p.width - W.paneX, p.height), overflow: "hidden" }}>
        <Wallpaper width={p.width - W.paneX} height={p.height} color="#202020" />
      </div>
      {bubbles.map((b) => (
        <BubbleView key={b.index} b={b} frame={frame} />
      ))}
      <div style={{ ...abs(W.paneX, 0, p.width - W.paneX, W.header.h), background: C.bar }} />
      <Avatar chat={chat} cx={W.header.avatarCx} cy={28} d={W.header.avatar} />
      <Label x={W.header.nameX} cy={p.contactHint ? 21 : 28} size={13.5} weight={700} color={C.text} maxWidth={330}>
        {chat.name}
      </Label>
      {p.contactHint ? (
        <Label x={W.header.nameX} cy={37} size={12} color="#A5A5A5" maxWidth={330}>
          {hint}
        </Label>
      ) : null}
      <div
        style={{
          ...abs(p.width - 130, 10, 120, 36),
          borderRadius: 18,
          background: "#222423",
          boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.08)",
        }}
      />
      <Glyph name="video" cx={p.width - 111} cy={28} size={21} color="#E9E9E9" weight={1.35} />
      <Glyph name="calls" cx={p.width - 70} cy={28} size={20} color="#E9E9E9" weight={1.45} />
      <Dots cx={p.width - 28} cy={28} color="#E9E9E9" gap={6} r={1.3} />
      <div
        style={{
          ...abs(W.paneX, p.height - W.composer.h, p.width - W.paneX, W.composer.h),
          background: C.bar,
        }}
      />
      <Glyph name="plus" cx={621.5} cy={p.height - 32} size={21} color="#EDEDED" weight={1.9} />
      <div
        style={{
          ...abs(fx, fy, fw, fh),
          borderRadius: 14,
          background: "#262628",
          boxShadow: "inset 0 0 0 0.5px #525254",
          overflow: "hidden",
        }}
      >
        <div style={{ ...abs(11, 0, room, fh), overflow: "hidden" }}>
          <Label x={-over} cy={fh / 2} size={13} color="#F3F4F3">
            {s.draft}
          </Label>
        </div>
        {caret ? (
          <div
            style={{
              ...abs(12 + Math.min(room, measure(s.draft, face(13))), fh / 2 - 8, 2, 16),
              borderRadius: 1,
              background: C.green,
            }}
          />
        ) : null}
        <Glyph name="emoji" cx={fw - 20} cy={fh / 2} size={19} color="#B9B9BA" weight={1.7} />
      </div>
      <div
        style={{
          ...abs(ax, ay, ad, ad),
          borderRadius: "50%",
          background: C.green,
          filter: s.pressed === "send" ? `brightness(${1 - 0.2 * s.pressT})` : undefined,
        }}
      >
        <Glyph name={s.draft ? "send" : "mic"} cx={ad / 2} cy={ad / 2} size={19} color="#0C1A10" weight={1.7} />
      </div>
    </>
  );
};

export const WhatsAppMac: React.FC<WhatsAppMacProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = whatsAppMacSchema.parse(raw);
  const s = stateAt(p, frame);
  const open = s.chat && p.chats.some((c) => c.id === s.chat);
  return (
    <WindowFrame width={p.width} height={p.height} scale={p.scale} shadow={p.shadow} background={C.pane}>
      {open ? <ChatPane p={p} s={s} frame={frame} /> : <EmptyPane p={p} />}
      <List p={p} s={s} />
      <Sidebar p={p} s={s} />
      <TrafficLights active={p.active} cy={16} cx={[16, 39, 62]} />
    </WindowFrame>
  );
};
