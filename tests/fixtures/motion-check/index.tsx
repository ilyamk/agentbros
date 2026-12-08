import { loadFont } from "@remotion/fonts";
import React from "react";
import { AbsoluteFill, Composition, Img, interpolate, registerRoot, useCurrentFrame } from "remotion";

/** Generated TrueType font with glyphs only for A-Z and space, so Cyrillic must fall back. */
const LATIN_ONLY_TTF =
  "AAEAAAAKAIAAAwAgT1MvMliBVioAAACsAAAAYGNtYXAAjQA8AAABDAAAADRnbHlmdcN1tgAAAUAAAAN0aGVhZGF2Q6IAAAS0AAAANmhoZWEFegIRAAAE7AAAACRobXR4QHQKKAAABRAAAABwbG9jYQAALp4AAAWAAAAAdG1heHAAHgAFAAAF9AAAACBuYW1lDWIkoQAABhQAAADKcG9zdP+fADIAAAbgAAAAIAADAfQBkAAFAAAAZABkAAAAAABkAGQAAAAAADIA+gAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAABOT05FAEAAIABaAyD/OAAAAyAAyAAAAAEAAAAAAfQCvAAAACAAAgAAAAEAAwABAAAADAAEACgAAAAGAAQAAQACACAAWv//AAAAIABB////4f/BAAEAAAAAAAAAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAGQAAAH0ArwAAwAAAQEBAQBkAAABkAAAAAACvAAA/UQAAQBkAAAB9AK8AAMAAAEBAQEAZAAAAZAAAAAAArwAAP1EAAEAZAAAAfQCvAADAAABAQEBAGQAAAGQAAAAAAK8AAD9RAABAAAAAQAAnu2d8V8PPPUACwPoAAAAAAAAAAAAAAAAAAAAAABkAAAB9AK8AAAACAACAAEAAAAAAAEAAAMg/zgAAAJYAGQAZAH0AAEAAAAAAAAAAAAAAAAAAAAcAlgAAAEsAAACWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAJYAGQCWABkAlgAZAAAAAAAAAAAAAAAAAAAACIAAABEAAAAZgAAAIgAAACqAAAAzAAAAO4AAAEQAAABMgAAAVQAAAF2AAABmAAAAboAAAHcAAAB/gAAAiAAAAJCAAACZAAAAoYAAAKoAAACygAAAuwAAAMOAAADMAAAA1IAAAN0AAEAAAAcAAQAAQAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAGAE4AAwABBAkAAQASAAAAAwABBAkAAgAOABIAAwABBAkAAwASACAAAwABBAkABAASADIAAwABBAkABQAWAEQAAwABBAkABgAiAFoATABhAHQAaQBuAE8AbgBsAHkAUgBlAGcAdQBsAGEAcgBMAGEAdABpAG4ATwBuAGwAeQBMAGEAdABpAG4ATwBuAGwAeQBWAGUAcgBzAGkAbwBuACAAMQAuADAATABhAHQAaQBuAE8AbgBsAHkALQBSAGUAZwB1AGwAYQByAAAAAwAAAAAAAP+cADIAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
void loadFont({ family: "LatinOnly", format: "truetype", url: `data:font/ttf;base64,${LATIN_ONLY_TTF}` });

const Label: React.FC<{ x: number; y: number; size?: number; font?: string; opacity?: number; children: React.ReactNode }> = ({ x, y, size = 20, font = "sans-serif", opacity = 1, children }) => (
  <div style={{ position: "absolute", left: x, top: y, fontSize: size, fontFamily: font, lineHeight: 1, color: "white", whiteSpace: "nowrap", opacity }}>{children}</div>
);
const Stage: React.FC<{ children: React.ReactNode }> = ({ children }) => <AbsoluteFill style={{ backgroundColor: "#123456" }}>{children}</AbsoluteFill>;
const Box: React.FC<{ x: number }> = ({ x }) => <div style={{ position: "absolute", left: x, top: 150, width: 20, height: 20, backgroundColor: "#ffcc00" }} />;

/** Holds the patterns that must not count: a crossfade, a mask reveal, a stroke-and-fill stack and a tight headline. */
const Clean: React.FC = () => {
  const frame = useCurrentFrame();
  const swap = interpolate(frame, [10, 20], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Stage>
      <Label x={10} y={10} font="LatinOnly">HELLO</Label>
      <Label x={10} y={40} opacity={1 - swap}>Outgoing words</Label>
      <Label x={10} y={40} opacity={swap}>Incoming words</Label>
      <div style={{ position: "absolute", left: 10, top: 70, width: 100, height: 24, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: interpolate(frame, [0, 29], [40, 0]), fontSize: 20, fontFamily: "sans-serif", color: "white" }}>Masked</div>
      </div>
      <Label x={150} y={10}>Layered</Label>
      <Label x={150} y={10}>Layered</Label>
      <Label x={150} y={70} size={40}>Tight</Label>
      <Label x={150} y={106} size={40}>nose</Label>
      <Box x={frame * 2} />
      <div style={{ position: "absolute", left: 245, top: 125, width: 70, height: 40, backgroundColor: "#0a0a0a" }}>
        <Label x={6} y={10} size={14}>Panel</Label>
      </div>
      <Label x={14} y={105}>Under a scrim</Label>
      <div style={{ position: "absolute", left: 10, top: 100, width: 100, height: 30, backgroundColor: "rgba(255, 255, 255, 0.3)" }} />
    </Stage>
  );
};

const LoopGood: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <Stage>
      <Label x={10} y={10}>Loop</Label>
      <Box x={100 + Math.round(50 * Math.sin((2 * Math.PI * frame) / 20))} />
    </Stage>
  );
};

const BrokenSeam: React.FC = () => (
  <Stage>
    <Label x={10} y={10}>Loop</Label>
    <Box x={useCurrentFrame() * 2} />
  </Stage>
);

const Overlap: React.FC = () => (
  <Stage>
    <Label x={10} y={10}>First line of text</Label>
    <Label x={20} y={14}>Second line of text</Label>
  </Stage>
);

const OffStage: React.FC = () => (
  <Stage>
    <Label x={250} y={10}>This sentence runs off the right edge</Label>
  </Stage>
);

const Region: React.FC = () => (
  <Stage>
    <div data-region="headline" style={{ position: "absolute", left: 10, top: 10, width: 60, height: 30 }}>
      <Label x={0} y={0}>Far too long for its panel</Label>
    </div>
  </Stage>
);

const SafeZone: React.FC = () => (
  <Stage>
    <Label x={100} y={40} size={60}>Under the status bar</Label>
  </Stage>
);

const Random: React.FC = () => (
  <Stage>
    <Label x={10} y={10}>Random</Label>
    <Box x={Math.floor(Math.random() * 300)} />
  </Stage>
);

const Fallback: React.FC = () => (
  <Stage>
    <Label x={10} y={10} font="LatinOnly, sans-serif">Привет</Label>
  </Stage>
);

const FadedFinal: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: "black" }}>
    <AbsoluteFill style={{ backgroundColor: "white", opacity: interpolate(useCurrentFrame(), [14, 29], [1, 0.2], { extrapolateLeft: "clamp" }) }}>
      <div style={{ position: "absolute", left: 10, top: 10, fontSize: 20, fontFamily: "sans-serif", color: "black" }}>Goodbye</div>
    </AbsoluteFill>
  </AbsoluteFill>
);

const BlackFrame: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame >= 10 && frame < 15) return <AbsoluteFill style={{ backgroundColor: "black" }} />;
  return (
    <Stage>
      <Label x={10} y={10}>Flash</Label>
    </Stage>
  );
};

/** Light and dark swap every two frames until frame 24: eleven full-frame transitions in a second. */
const Strobe: React.FC = () => {
  const frame = useCurrentFrame();
  const dark = frame < 24 && Math.floor(frame / 2) % 2 === 1;
  return (
    <AbsoluteFill style={{ backgroundColor: dark ? "#202020" : "#f0f0f0" }}>
      <Label x={10} y={10}>Strobe</Label>
    </AbsoluteFill>
  );
};

const Throws: React.FC = () => {
  if (useCurrentFrame() >= 10) throw new Error("Deliberate fixture failure");
  return (
    <Stage>
      <Label x={10} y={10}>Throws</Label>
    </Stage>
  );
};

const ConsoleError: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame === 5) console.error("Deliberate fixture console error");
  return (
    <Stage>
      <Label x={10} y={10}>Console</Label>
    </Stage>
  );
};

let visitedFirstFrame = false;
const OnlyInSequence: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame === 0) visitedFirstFrame = true;
  if (!visitedFirstFrame) throw new Error("Needs an earlier frame");
  return (
    <Stage>
      <Label x={10} y={10}>Sequence</Label>
    </Stage>
  );
};

/** Three lines rising and fading in together, the same way, from frame 3: no order. */
const SlopEntry: React.FC = () => {
  const frame = useCurrentFrame();
  const rise = interpolate(frame, [3, 13], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Stage>
      <Label x={200} y={10}>Brand</Label>
      {["Fast", "Smart", "Secure"].map((word, index) => (
        <div key={word} style={{ position: "absolute", left: 10, top: 10 + index * 40, fontSize: 20, fontFamily: "sans-serif", lineHeight: 1, color: "white", opacity: rise, transform: `translateY(${(1 - rise) * 20}px)` }}>
          {word}
        </div>
      ))}
    </Stage>
  );
};

/** One headline on the centre line in every frame. */
const SlopCentred: React.FC = () => (
  <Stage>
    <div style={{ position: "absolute", left: 0, right: 0, top: 70, fontSize: 24, fontFamily: "sans-serif", lineHeight: 1, color: "white", textAlign: "center" }}>Centred</div>
  </Stage>
);

const SlopEmoji: React.FC = () => (
  <Stage>
    <Label x={10} y={10}>Launch 🚀</Label>
  </Stage>
);

/** A violet-to-indigo ground and a frosted-glass card. */
const SlopPalette: React.FC = () => (
  <AbsoluteFill style={{ backgroundImage: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}>
    <div id="card" style={{ position: "absolute", left: 160, top: 40, width: 120, height: 80, backgroundColor: "rgba(255, 255, 255, 0.15)", backdropFilter: "blur(12px)" }} />
    <Label x={10} y={10}>Palette</Label>
  </AbsoluteFill>
);

/** A card drawn over the lane label it sits next to: text under a box, which textOverlap cannot see. */
const Occluded: React.FC = () => (
  <Stage>
    <Label x={10} y={60}>Lane label</Label>
    <div id="card" style={{ position: "absolute", left: 50, top: 52, width: 90, height: 36, backgroundColor: "#f0f0f0", borderRadius: 6 }} />
  </Stage>
);

/** A solid near-black box in a corner, holding nothing and framing nothing. */
const StrayBlock: React.FC = () => (
  <Stage>
    <Label x={10} y={10}>Headline</Label>
    <div id="stray" style={{ position: "absolute", left: 270, top: 130, width: 40, height: 40, backgroundColor: "#050505" }} />
  </Stage>
);

/** A bezel frame with a clear screen, over a whole label inside it. */
const BEZEL = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><path fill-rule="evenodd" fill="#222" d="M0 0h120v80H0zM10 10v60h100V10z"/></svg>')}`;

/** Product chrome that must not count: a label inside a bezel picture, a fade edge over a list, a dark lane of bars. */
const UiChrome: React.FC = () => (
  <Stage>
    <Label x={30} y={30}>On screen</Label>
    <Img id="bezel" src={BEZEL} style={{ position: "absolute", left: 10, top: 10, width: 120, height: 80 }} />
    <Label x={170} y={20}>First row</Label>
    <Label x={170} y={50}>Second row</Label>
    <div style={{ position: "absolute", left: 160, top: 45, width: 150, height: 35, backgroundImage: "linear-gradient(to bottom, rgba(18, 52, 86, 0), #123456)" }} />
    <div id="lane" style={{ position: "absolute", left: 20, top: 120, width: 120, height: 30, backgroundColor: "#0b0b0b" }}>
      <div style={{ position: "absolute", left: 10, top: 10, width: 40, height: 10, backgroundColor: "#33cc99" }} />
      <div style={{ position: "absolute", left: 60, top: 10, width: 25, height: 10, backgroundColor: "#ff6633" }} />
    </div>
  </Stage>
);

const small = { width: 320, height: 180, fps: 30, durationInFrames: 30 };
const ReadabilityFixture: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const background = frame < 30 ? "#666" : "#999";
  return (
    <AbsoluteFill style={{ background }}>
      <div style={{ position: "absolute", left: 9, top: 8, fontFamily: "sans-serif", fontSize: 22, color: "#888" }}>Низкий контраст</div>
      <div style={{ position: "absolute", left: 9, top: 43, fontFamily: "sans-serif", fontSize: 24, color: "#fff", background: "#000", opacity }}>Readable fade</div>
      <div style={{ position: "absolute", left: 9, top: 92, fontFamily: "sans-serif", fontSize: 5, color: "#fff" }}>Tiny label</div>
      {frame >= 18 && frame <= 24 && <Label x={9} y={118}>A message to read</Label>}
      <Box x={frame} />
    </AbsoluteFill>
  );
};
/** Frame 3 blocks the page's main thread forever: the forced hang the watchdog must end with TIMEOUT. */
const Hang: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame === 3) for (;;) {
    /* never returns */
  }
  return <AbsoluteFill style={{ background: "#222" }} />;
};
const fixtures: Record<string, React.FC> = { Hang, Clean, LoopGood, BrokenSeam, Overlap, OffStage, Region, Random, Fallback, FadedFinal, BlackFrame, Strobe, Throws, ConsoleError, OnlyInSequence, SlopEntry, SlopCentred, SlopEmoji, SlopPalette, Occluded, StrayBlock, UiChrome };

const Root: React.FC = () => (
  <>
    {Object.entries(fixtures).map(([id, component]) => (
      <Composition key={id} id={id} component={component} {...small} />
    ))}
    <Composition id="SafeZone" component={SafeZone} width={1080} height={1920} fps={30} durationInFrames={6} />
    <Composition id="ReadabilityFixture" component={ReadabilityFixture} {...small} durationInFrames={60} />
  </>
);

registerRoot(Root);
