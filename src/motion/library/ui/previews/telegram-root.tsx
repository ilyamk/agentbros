import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { TelegramLite, telegramLiteLayout, type TelegramLiteProps } from "../TelegramLite";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the TelegramLite replica (Telegram Lite 7.4.7 for macOS, night theme).
 *
 * - `TelegramStill`: 1005 x 726, the window alone at the origin like the dated references (render with --scale=2).
 *   `view`: chats, settings, advanced, export, progress or done; `locale`: en or ru; `exportScroll`, `preset`:
 *     pnpm exec remotion still src/motion/library/ui/previews/telegram-root.tsx TelegramStill \
 *       out/qa/telegram/export.png --scale=2 --props='{"view":"export","locale":"ru"}'
 * - `TelegramDemo`: 1920 x 1080, 12 s: Settings, Advanced, Export Telegram data, the OKKO ticks, JSON, Export,
 *   progress, done.
 */

const StillFrame: React.FC<TelegramLiteProps> = (props) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <TelegramLite shadow={false} {...props} />
  </AbsoluteFill>
);

const SCALE = 1.25;
const demoProps: TelegramLiteProps = {
  scale: SCALE,
  advancedScroll: 0,
  script: [
    { type: "openMenu", at: 4 },
    { type: "openSettings", at: 24 },
    { type: "open", at: 40, page: "advanced" },
    { type: "scroll", at: 65, to: "end" },
    { type: "openExport", at: 100 },
    { type: "toggle", at: 125, option: "stories" },
    { type: "toggle", at: 140, option: "music" },
    { type: "scroll", at: 155, to: "chats" },
    { type: "toggle", at: 165, option: "onlyMy.privateGroups" },
    { type: "toggle", at: 175, option: "privateChannels" },
    { type: "toggle", at: 183, option: "onlyMy.privateChannels" },
    { type: "toggle", at: 190, option: "publicGroups" },
    { type: "toggle", at: 205, option: "publicChannels" },
    { type: "scroll", at: 220, to: "end" },
    { type: "toggle", at: 245, option: "other" },
    { type: "format", at: 260, value: "json" },
    { type: "startExport", at: 285 },
    { type: "progress", at: 300, messages: 4200, overall: 0.4 },
    { type: "progress", at: 320, chat: 6, name: "Product Updates", messages: 310, total: 1840, overall: 0.7 },
    { type: "finish", at: 340, files: 4, sizeMb: 61.4 },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "search" },
  { at: 40, target: "settings.advanced" },
  { at: 100, target: "advanced.exportData" },
  { at: 125, target: "export.stories" },
  { at: 140, target: "export.music" },
  { at: 175, target: "export.privateChannels" },
  { at: 190, target: "export.publicGroups" },
  { at: 205, target: "export.publicChannels" },
  { at: 245, target: "export.other" },
  { at: 260, target: "export.format.json" },
  { at: 285, target: "export.start" },
  { at: 350, target: "done.show" },
];

const Demo: React.FC = () => {
  const w = 1005 * SCALE;
  const h = 726 * SCALE;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
      <div style={{ position: "absolute", left: (1920 - w) / 2, top: (1080 - h) / 2 }}>
        <TelegramLite {...demoProps} />
        <PreviewPointer at={(frame) => pointerAt(frame, keys, (f, t) => telegramLiteLayout(demoProps, f)[t])} />
      </div>
    </AbsoluteFill>
  );
};

const TelegramRoot: React.FC = () => (
  <>
    <Composition
      id="TelegramStill"
      component={StillFrame}
      width={1005}
      height={726}
      fps={30}
      durationInFrames={1}
      defaultProps={{ view: "export" } as TelegramLiteProps}
    />
    <Composition id="TelegramDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={370} />
  </>
);

registerRoot(TelegramRoot);
