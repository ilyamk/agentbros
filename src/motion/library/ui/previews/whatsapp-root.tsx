import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { WhatsAppMac, whatsAppMacLayout, type WhatsAppMacProps } from "../WhatsAppMac";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the WhatsAppMac replica (WhatsApp for Mac 26.49.75, dark).
 *
 * - `WhatsAppStill`: 1200 x 800, the window alone at the origin, like the dated 1x references:
 *     pnpm exec remotion still src/motion/library/ui/previews/whatsapp-root.tsx WhatsAppStill \
 *       out/qa/whatsapp/chat-en.png --props='{"chat":"jordan","active":false}'
 * - `WhatsAppDemo`: 1920 x 1080, 6 s: open a chat, type, send, the reply.
 */

const Still: React.FC<WhatsAppMacProps> = (props) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <WhatsAppMac shadow={false} {...props} />
  </AbsoluteFill>
);

const SCALE = 1.2;
export const demoProps: WhatsAppMacProps = {
  scale: SCALE,
  script: [
    { type: "hover", at: 18, target: "chat.jordan" },
    { type: "open", at: 26, chat: "jordan" },
    { type: "type", at: 55, text: "I will be ten minutes early", duration: 42 },
    { type: "press", at: 112, target: "send" },
    { type: "send", at: 114 },
    { type: "read", at: 130 },
    { type: "receive", at: 145, text: "No problem, the door is open" },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "search" },
  { at: 26, target: "chat.jordan" },
  { at: 113, target: "send" },
];

const Demo: React.FC = () => {
  const w = 1200 * SCALE;
  const h = 800 * SCALE;
  const boxes = (f: number, t: string): [number, number, number, number] | undefined => {
    const b = whatsAppMacLayout(demoProps, f)[t];
    return b ? [b[0] * SCALE, b[1] * SCALE, b[2] * SCALE, b[3] * SCALE] : undefined;
  };
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #12372F 0%, #1F4A55 55%, #14161C 100%)" }}>
      <div style={{ position: "absolute", left: (1920 - w) / 2, top: (1080 - h) / 2 }}>
        <WhatsAppMac {...demoProps} />
        <PreviewPointer at={(frame) => pointerAt(frame, keys, boxes)} />
      </div>
    </AbsoluteFill>
  );
};

const Root: React.FC = () => (
  <>
    <Composition
      id="WhatsAppStill"
      component={Still}
      width={1200}
      height={800}
      fps={30}
      durationInFrames={1}
      defaultProps={{} as WhatsAppMacProps}
    />
    <Composition id="WhatsAppDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={180} />
  </>
);

registerRoot(Root);
