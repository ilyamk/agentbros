import React from "react";
import { AbsoluteFill, Composition, registerRoot, staticFile, type CalculateMetadataFunction } from "remotion";
import { AppleMail, appleMailLayout, type AppleMailProps } from "../AppleMail";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the AppleMail replica (Mail, macOS 26 dark).
 *
 * - `MailStill`: 1022 x 617, the window alone at the origin like the dated 1x references (render with
 *   --scale=2). `sheet`: none, email, providers or alert; `locale`: en or ru. `refKey` merges a git-ignored
 *   props file, public/projects/app-replicas/mail-ref-props.json, for a local difference image only:
 *     pnpm exec remotion still src/motion/library/ui/previews/mail-root.tsx MailStill \
 *       out/qa/mail/providers.png --scale=2 --props='{"sheet":"providers","locale":"ru"}'
 * - `MailDemo`: 1920 x 1080, 8 s: Add Account opens, "choose from a list.", scroll to Other Mail
 *   Account, back up, choose Google, the browser alert, Open Browser.
 */

type StillProps = AppleMailProps & { refKey?: string };

const StillFrame: React.FC<StillProps> = ({ refKey: _refKey, ...props }) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <AppleMail shadow={false} {...props} />
  </AbsoluteFill>
);

const withReference: CalculateMetadataFunction<StillProps> = async ({ props }) => {
  if (!props.refKey) return { props };
  try {
    const res = await fetch(staticFile("projects/app-replicas/mail-ref-props.json"));
    if (!res.ok) return { props };
    const json = (await res.json()) as Record<string, AppleMailProps>;
    return { props: { ...props, ...(json[props.refKey] ?? {}) } };
  } catch {
    return { props };
  }
};

const SCALE = 1.25;
const demoProps: AppleMailProps = {
  scale: SCALE,
  script: [
    { type: "openSheet", at: 15 },
    { type: "showProviders", at: 60 },
    { type: "scroll", at: 95, to: 80 },
    { type: "scroll", at: 130, to: 39 },
    { type: "choose", at: 160, provider: "google" },
    { type: "press", at: 215, target: "alert.openBrowser" },
    { type: "closeAlert", at: 218 },
    { type: "close", at: 222 },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "compose" },
  { at: 60, target: "sheet.chooseList" },
  { at: 160, target: "provider.google" },
  { at: 215, target: "alert.openBrowser" },
];

const Demo: React.FC = () => {
  const w = 1022 * SCALE;
  const h = 617 * SCALE;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
      <div style={{ position: "absolute", left: (1920 - w) / 2, top: (1080 - h) / 2 }}>
        <AppleMail {...demoProps} />
        <PreviewPointer at={(frame) => pointerAt(frame, keys, (f, t) => appleMailLayout(demoProps, f)[t])} />
      </div>
    </AbsoluteFill>
  );
};

const MailRoot: React.FC = () => (
  <>
    <Composition
      id="MailStill"
      component={StillFrame}
      width={1022}
      height={617}
      fps={30}
      durationInFrames={1}
      defaultProps={{ sheet: "email" } as StillProps}
      calculateMetadata={withReference}
    />
    <Composition id="MailDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={240} />
  </>
);

registerRoot(MailRoot);
