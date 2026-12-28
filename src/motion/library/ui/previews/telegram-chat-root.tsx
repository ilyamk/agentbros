import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { TelegramLite, telegramLiteLayout, type TelegramLiteProps } from "../TelegramLite";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the TelegramLite replica's open chat (night theme), beside telegram-root.tsx (settings and export).
 *
 * - `TelegramChatStill`: 1011 x 729, the window alone at the origin, the size of the 2026-12-25 captures:
 *     pnpm exec remotion still src/motion/library/ui/previews/telegram-chat-root.tsx TelegramChatStill \
 *       out/qa/telegram/chat-en.png --scale=2 --props='{"view":"chat","chat":"group"}'
 *   Props replace the defaults one by one, so `locale` alone switches the interface and keeps the English demo chats.
 * - `TelegramChatDemo`: 1920 x 1080, 9 s: open a chat, type a message that wraps, open another (the draft stays), come
 *   back, send, the answer.
 */

const chats: NonNullable<TelegramLiteProps["chats"]> = [
  {
    id: "maya",
    name: "Maya Chen",
    unread: 2,
    color: "violet",
    messages: [
      { from: "me", text: "The estimate is in your inbox.", time: "17:20", date: "December 18" },
      { from: "them", text: "Thanks, reading it now.", time: "10:40", date: "December 21" },
      { from: "them", text: "Two questions about January, can you talk today?", time: "10:42" },
    ],
  },
  {
    id: "group",
    name: "Studio North",
    kind: "group",
    members: 4,
    unread: 3,
    color: "orange",
    messages: [
      {
        from: "them",
        sender: "Vera Lund",
        text: "The mockups are in the shared folder",
        time: "10:12",
        date: "December 21",
      },
      { from: "them", sender: "Vera Lund", text: "Tell me what to change", time: "10:13" },
      { from: "them", sender: "Oscar Mills", text: "The second one is the best", time: "10:15" },
    ],
  },
  {
    id: "ingrid",
    name: "Ingrid Lind",
    time: "Sun",
    color: "green",
    messages: [
      {
        from: "me",
        text: "Hi Ingrid! Here is the plan for Wednesday: we start at ten, look at the first results together and choose what goes into January.",
        time: "13:11",
        date: "December 20",
      },
    ],
  },
  { id: "saved", name: "Saved Messages", kind: "saved", color: "blue" },
  { id: "tamara", name: "Tamara Lunn", preview: "Thanks, everything arrived", time: "Fri", color: "pink" },
];

const Still: React.FC<TelegramLiteProps> = (props) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <TelegramLite shadow={false} {...props} />
  </AbsoluteFill>
);

const SCALE = 1.25;
const demoProps: TelegramLiteProps = {
  scale: SCALE,
  chats,
  script: [
    { type: "open", at: 26, chat: "maya" },
    {
      type: "type",
      at: 45,
      text: "Yes, call me after lunch. I will bring the January plan and the list of what we have already done.",
      duration: 75,
    },
    { type: "open", at: 140, chat: "ingrid" },
    { type: "open", at: 175, chat: "maya" },
    { type: "press", at: 198, target: "send" },
    { type: "send", at: 200 },
    { type: "message", at: 235, text: "Great, talk soon!" },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "search" },
  { at: 26, target: "chat.maya" },
  { at: 140, target: "chat.ingrid" },
  { at: 175, target: "chat.maya" },
  { at: 199, target: "send" },
];

const Demo: React.FC = () => (
  <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
    <div style={{ position: "absolute", left: (1920 - 1005 * SCALE) / 2, top: (1080 - 726 * SCALE) / 2 }}>
      <TelegramLite {...demoProps} />
      <PreviewPointer at={(frame) => pointerAt(frame, keys, (f, t) => telegramLiteLayout(demoProps, f)[t])} />
    </div>
  </AbsoluteFill>
);

const Root: React.FC = () => (
  <>
    <Composition
      id="TelegramChatStill"
      component={Still}
      width={1011}
      height={729}
      fps={30}
      durationInFrames={1}
      defaultProps={{ view: "chat", chat: "ingrid", width: 1011, height: 729, chats } as TelegramLiteProps}
    />
    <Composition id="TelegramChatDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={270} />
  </>
);

registerRoot(Root);
