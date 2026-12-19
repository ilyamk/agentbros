import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { MacContacts, macContactsLayout, type MacContactsProps } from "../MacContacts";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the MacContacts replica (Contacts, macOS 26 dark).
 *
 * - `ContactsStill`: 931 x 438, the window alone at the origin, like the dated 1x references (render with --scale=2
 *   for a retina still). `state` picks: card (a contact selected), all (after ⌘A), menu (File open), export (File ▸
 *   Export with Export vCard… highlighted), sheet (the vCard save sheet); `locale` en|ru:
 *     pnpm exec remotion still src/motion/library/ui/previews/contacts-root.tsx ContactsStill \
 *       out/qa/contacts/sheet-ru.png --scale=2 --props='{"state":"sheet","locale":"ru"}'
 * - `ContactsDemo`: 1920 x 1080, 8 s: select a card, ⌘A, File ▸ Export ▸ Export vCard…, the save sheet, Save.
 */

type State = "card" | "all" | "menu" | "export" | "sheet";
type StillProps = MacContactsProps & { state?: State };

const stateProps: Record<State, MacContactsProps> = {
  card: { selected: "alex-morgan" },
  all: { selected: "all" },
  menu: { selected: "all", menu: "file" },
  export: { selected: "all", menu: "export", script: [{ type: "highlight", at: 0, item: "vcard" }] },
  sheet: { selected: "all", sheet: true },
};

const StillFrame: React.FC<StillProps> = ({ state = "card", ...props }) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <MacContacts shadow={false} total={313} {...stateProps[state]} {...props} />
  </AbsoluteFill>
);

const SCALE = 1.55;
const demoProps: MacContactsProps = {
  scale: SCALE,
  selected: "alex-morgan",
  total: 313,
  menuOrigin: [92, -8],
  script: [
    { type: "select", at: 25, contact: "jordan-lee" },
    { type: "selectAll", at: 55 },
    { type: "openMenu", at: 90 },
    { type: "highlight", at: 104, item: "export" },
    { type: "highlight", at: 120, item: "vcard" },
    { type: "exportVcard", at: 132 },
    { type: "press", at: 200, target: "sheet.save" },
    { type: "closeSheet", at: 204 },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "search" },
  { at: 25, target: "contact.jordan-lee" },
  { at: 90, target: "menu.file.newCard" },
  { at: 104, target: "menu.file.export" },
  { at: 120, target: "menu.export.vcard" },
  { at: 200, target: "sheet.save" },
];

const Demo: React.FC = () => {
  const w = 931 * SCALE;
  const h = 438 * SCALE;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
      <div style={{ position: "absolute", left: (1920 - w) / 2, top: (1080 - h) / 2 }}>
        <MacContacts {...demoProps} />
        <PreviewPointer at={(frame) => pointerAt(frame, keys, (f, t) => macContactsLayout(demoProps, f)[t])} />
      </div>
    </AbsoluteFill>
  );
};

const ContactsRoot: React.FC = () => (
  <>
    <Composition
      id="ContactsStill"
      component={StillFrame}
      width={931}
      height={438}
      fps={30}
      durationInFrames={1}
      defaultProps={{ state: "card" } as StillProps}
    />
    <Composition id="ContactsDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={240} />
  </>
);

registerRoot(ContactsRoot);
