import React from "react";
import { AbsoluteFill, Composition, registerRoot, staticFile, type CalculateMetadataFunction } from "remotion";
import { MacSettings, macSettingsLayout, type MacSettingsProps } from "../MacSettings";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the MacSettings replica (System Settings, macOS 26 dark).
 *
 * - `SettingsStill`: 740 x 522, the window alone at the origin, like the dated 1x references (render with
 *   --scale=2 for a retina still). `state` picks a pane: accounts, account, fda, calendars; `locale` en|ru.
 *   `refKey` merges a git-ignored props file, public/projects/app-replicas/settings-ref-props.json (the
 *   reference's own text, for a local difference image only; never committed):
 *     pnpm exec remotion still src/motion/library/ui/previews/settings-root.tsx SettingsStill \
 *       out/qa/settings/accounts.png --scale=2 --props='{"state":"accounts","locale":"ru"}'
 * - `SettingsDemo`: 1920 x 1080, 8 s: Internet Accounts, a new Google account row grows in, open it,
 *   switch Notes off, back, then Privacy & Security › Full Disk Access and switch OKKO on.
 */

type StillProps = MacSettingsProps & { state?: "accounts" | "account" | "fda" | "calendars"; refKey?: string };

const paneOf = {
  accounts: "internet-accounts",
  account: "account:alex",
  fda: "full-disk-access",
  calendars: "calendars",
};

const StillFrame: React.FC<StillProps> = ({ state = "accounts", refKey: _refKey, ...props }) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <MacSettings shadow={false} pane={paneOf[state]} {...props} />
  </AbsoluteFill>
);

const withReference: CalculateMetadataFunction<StillProps> = async ({ props }) => {
  if (!props.refKey) return { props };
  try {
    const res = await fetch(staticFile("projects/app-replicas/settings-ref-props.json"));
    if (!res.ok) return { props };
    const json = (await res.json()) as Record<string, MacSettingsProps>;
    return { props: { ...props, ...(json[props.refKey] ?? {}) } };
  } catch {
    return { props };
  }
};

const SCALE = 1.6;
const demoProps: MacSettingsProps = {
  scale: SCALE,
  accounts: [{ id: "icloud", kind: "icloud", name: "iCloud", services: ["mail", "contacts", "calendars", "notes"] }],
  script: [
    {
      type: "addAccount",
      at: 20,
      account: {
        id: "alex",
        kind: "google",
        name: "Alex Morgan",
        email: "alex.morgan@example.com",
        services: ["mail", "contacts", "calendars", "notes"],
      },
    },
    { type: "open", at: 60, account: "alex" },
    { type: "toggle", at: 100, target: "switch.notes" },
    { type: "back", at: 130 },
    { type: "navigate", at: 165, pane: "full-disk-access" },
    { type: "toggle", at: 205, target: "fda.okko" },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "title" },
  { at: 60, target: "account.alex" },
  { at: 100, target: "switch.notes" },
  { at: 130, target: "back" },
  { at: 165, target: "sidebar.privacy" },
  { at: 205, target: "fda.okko" },
];

const Demo: React.FC = () => {
  const w = 740 * SCALE;
  const h = 522 * SCALE;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
      <div style={{ position: "absolute", left: (1920 - w) / 2, top: (1080 - h) / 2 }}>
        <MacSettings {...demoProps} />
        <PreviewPointer at={(frame) => pointerAt(frame, keys, (f, t) => macSettingsLayout(demoProps, f)[t])} />
      </div>
    </AbsoluteFill>
  );
};

const SettingsRoot: React.FC = () => (
  <>
    <Composition
      id="SettingsStill"
      component={StillFrame}
      width={740}
      height={522}
      fps={30}
      durationInFrames={1}
      defaultProps={{ state: "accounts" } as StillProps}
      calculateMetadata={withReference}
    />
    <Composition id="SettingsDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={240} />
  </>
);

registerRoot(SettingsRoot);
