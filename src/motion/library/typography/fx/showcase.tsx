/**
 * Demo entry for the type effects (docs/type-effects-plan.md): `TypeFxReel` plays every block and the three new caption
 * presets back to back with their default props; `TypeFxBoard` loops all of them at once on a square grid. Each comes in
 * landscape (1920×1080) and vertical for shorts (`-V`, 1080×1920). Every block renders at full composition size, so it
 * lays itself out for that format, and the board only scales it down into its tile.
 *
 *   npx remotion render src/motion/library/typography/fx/showcase.tsx TypeFxBoard-V out/type-fx/board-vertical.mp4 --public-dir <empty dir>
 */
import React from "react";
import { AbsoluteFill, Composition, Loop, registerRoot, Series } from "remotion";
import type { LibraryItem } from "../../types";
import { items as captionItems } from "../../captions";
import { items as glyph } from "./glyph";
import { items as haze } from "./haze";
import { items as physical } from "./physical";
import { items as space } from "./space";
import { items as solid } from "./solid";
import { items as breakup } from "./breakup";

const CAPTIONS = ["caption-ghost-ink", "caption-neon-sign", "caption-haze-soft"];
type Size = { width: number; height: number };
const LANDSCAPE: Size = { width: 1920, height: 1080 };
const VERTICAL: Size = { width: 1080, height: 1920 };

const ITEMS: LibraryItem[] = [
  ...haze,
  ...glyph,
  ...physical,
  ...space,
  ...solid,
  ...breakup,
  ...CAPTIONS.map((id) => captionItems.find((item) => item.id === id)!),
];

const lengthOf = (item: LibraryItem) => item.durationForProps?.(item.defaultProps) ?? item.durationInFrames;

const Label: React.FC<{ text: string; size: number }> = ({ text, size }) => (
  <div
    style={{
      position: "absolute",
      left: size * 1.2,
      bottom: size * 1.0,
      padding: `${size * 0.3}px ${size * 0.6}px`,
      borderRadius: size * 0.4,
      background: "rgba(10,10,12,0.72)",
      color: "rgba(255,255,255,0.86)",
      fontFamily: "JetBrains Mono, ui-monospace, monospace",
      fontSize: size,
      letterSpacing: "0.02em",
    }}
  >
    {text}
  </div>
);

const Block: React.FC<{ item: LibraryItem }> = ({ item }) => {
  const Component = item.component;
  return <Component {...item.defaultProps} />;
};

/** Every effect in turn, each for its own default length, hard cuts between them. */
const TypeFxReel: React.FC<{ label: number }> = ({ label }) => (
  <AbsoluteFill style={{ backgroundColor: "#0b0b0d" }}>
    <Series>
      {ITEMS.map((item) => (
        <Series.Sequence key={item.id} durationInFrames={lengthOf(item)}>
          <Block item={item} />
          <Label text={item.id} size={label} />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);

const COLS = Math.ceil(Math.sqrt(ITEMS.length));
const GAP = 6;

/** All of them at once, each looping its own length inside a tile shaped like the composition. */
const TypeFxBoard: React.FC<Size> = ({ width: W, height: H }) => {
  const tileW = (W - GAP * (COLS + 1)) / COLS;
  const tileH = (tileW * H) / W;
  const rows = Math.ceil(ITEMS.length / COLS);
  const top = (H - (rows * tileH + GAP * (rows - 1))) / 2;
  const scale = tileW / W;
  return (
    <AbsoluteFill style={{ backgroundColor: "#050506" }}>
      {ITEMS.map((item, index) => (
        <div
          key={item.id}
          style={{
            position: "absolute",
            left: GAP + (index % COLS) * (tileW + GAP),
            top: top + Math.floor(index / COLS) * (tileH + GAP),
            width: tileW,
            height: tileH,
            overflow: "hidden",
            borderRadius: 6,
          }}
        >
          <div
            style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: "0 0", position: "relative" }}
          >
            <Loop durationInFrames={lengthOf(item)}>
              <Block item={item} />
            </Loop>
            <Label text={item.id} size={W > H ? 40 : 46} />
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

const reelLength = ITEMS.reduce((sum, item) => sum + lengthOf(item), 0);

const Root: React.FC = () => (
  <>
    <Composition
      id="TypeFxReel"
      component={TypeFxReel}
      defaultProps={{ label: 22 }}
      durationInFrames={reelLength}
      fps={30}
      {...LANDSCAPE}
    />
    <Composition
      id="TypeFxReel-V"
      component={TypeFxReel}
      defaultProps={{ label: 26 }}
      durationInFrames={reelLength}
      fps={30}
      {...VERTICAL}
    />
    <Composition
      id="TypeFxBoard"
      component={TypeFxBoard}
      defaultProps={LANDSCAPE}
      durationInFrames={360}
      fps={30}
      {...LANDSCAPE}
    />
    <Composition
      id="TypeFxBoard-V"
      component={TypeFxBoard}
      defaultProps={VERTICAL}
      durationInFrames={360}
      fps={30}
      {...VERTICAL}
    />
  </>
);

registerRoot(Root);
