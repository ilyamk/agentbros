import { kinds, opticalStock } from "../../motion/library/effects/optical/plan";
import { OVERLAY_CATEGORIES } from "../timeline-ir/overlays";
import { lightFormKinds, lightFormStock } from "../../motion/library/effects/light-form-plan";
import type { Family } from "../../types/art-direction";
import type { DirectionBrief } from "../../types/playbook-plan";
import type { Playbook, PlaybookFormat } from "../../types/playbook";
import { CUT_PRESENTATIONS, isCutPresentation } from "../fx/cut-transitions";
import { readCatalogue, starterFor } from "./starter";

type Beat = DirectionBrief["beats"][number];
type Profile = { blocks: string[]; inspect: string; guide: string };

export const disciplines = {
  continuity: {
    blocks: ["shared-element-carry", "match-cut", "crystal-gate"],
    inspect: "Track a single landmark on both sides of the cut. Compare with a straight cut at normal speed.",
    guide: "motion-library",
  },
  material: {
    blocks: [
      "optical-fabric",
      "optical-liquid",
      "optical-organic",
      "light-form-silk",
      "light-form-tide",
      "material-fill",
      "liquid-light",
      "ripple-drain",
    ],
    inspect: "Check viscosity against scale, silhouettes and light direction. Simulate only after the movement reads.",
    guide: "vork",
  },
  optics: {
    blocks: ["optical-optics", "optical-glass", "optical-camera", "focus-pull", "parallax-rig"],
    inspect: "Track the focus plane and near-plane parallax. Hold the subject sharp during its reading window.",
    guide: "photoreal-3d",
  },
  particles: {
    blocks: ["optical-particles", "light-form-resonance", "particle-assemble", "scatter-field"],
    inspect: "Follow particle identity through the attraction and release. Inspect the silhouette at thumbnail size.",
    guide: "vork",
  },
  geometry: {
    blocks: [
      "optical-terrain",
      "optical-organic",
      "optical-glass",
      "light-form-iris",
      "light-form-prism",
      "point-sphere",
      "extruded-mark",
    ],
    inspect: "Scrub the widest rotation for collisions, disappearing edges and density changes.",
    guide: "drei-techniques",
  },
  type: {
    blocks: ["optical-type", "type-hero-word", "hierarchy-reveal", "behind-pop-word"],
    inspect: "Read at delivery size. Check glyph coverage, accents, line breaks and the settled hold in each language.",
    guide: "captions-styles",
  },
  product: {
    blocks: ["studio-product-stage", "focus-pull", "render-plate"],
    inspect: "Compare the silhouette to the actual product. Inspect contact, reflected sources and highlight clipping.",
    guide: "photoreal-3d",
  },
  editorial: {
    blocks: ["type-lower-third", "hierarchy-reveal", "paper-fibre"],
    inspect: "Check hierarchy with audio muted. Leave one place to look and a clean frame for the next cut.",
    guide: "template-recipes",
  },
  documentary: {
    blocks: ["paper-collage-assemble", "photo-move", "paper-fibre", "light-form-relief"],
    inspect: "Keep dates, attribution and uncertainty visible. Listen across both cuts for lost qualifications.",
    guide: "footage-editing",
  },
  interface: {
    blocks: ["ui-camera-read", "ui-punch-reframe", "ui-annotate"],
    inspect:
      "Pin a real capture. Follow the gesture into the changed state and prove it remains readable without narration.",
    guide: "real-ui",
  },
  data: {
    blocks: ["data-ranked-evidence", "viz-scene", "data-unit-tray"],
    inspect: "Bind the original units, denominator and source. Compare the resting chart and the labels to the source.",
    guide: "chart-evidence",
  },
  atmosphere: {
    blocks: ["optical-atmosphere", "optical-optics", "film-finish", "camera-breath", "mesh-gradient"],
    inspect: "Compare clean and finished plates at equal exposure. Look for pumping blacks and moving grain on type.",
    guide: "colour-grading",
  },
} satisfies Record<Family, Profile>;

const startingPoint: Record<string, Family> = {
  "ad-experiments": "continuity",
  "ai-film": "optics",
  "animated-infographic": "data",
  "app-store-preview": "interface",
  "avatar-presenter": "editorial",
  "case-study": "documentary",
  "catalogue-videos": "product",
  "content-series": "continuity",
  "event-recap": "documentary",
  explainer: "data",
  "feature-update": "interface",
  "footage-edit": "editorial",
  localise: "type",
  "localise-campaign": "type",
  "micro-drama": "optics",
  "motion-design": "geometry",
  "photo-slideshow": "documentary",
  "product-hud-story": "interface",
  "product-promo": "product",
  "product-tutorial": "interface",
  "reference-family": "continuity",
  "shorts-from-long": "editorial",
  "stock-montage": "atmosphere",
  "teaser-trailer": "optics",
  "ugc-ad": "editorial",
  "video-remix": "continuity",
};
export function startingCraft(book: Playbook, format: PlaybookFormat) {
  const family = startingPoint[book.id] ?? "editorial";
  return {
    family,
    inspect: disciplines[family].inspect,
    guide: "docs/" + disciplines[family].guide + ".md",
    composition: {
      vertical:
        "Stage the action on the vertical axis. Reserve the platform interface and check the first and final words.",
      landscape:
        "Use the horizontal sightline. Test the next entry against the previous exit before adding camera travel.",
      square:
        "Recompose around the main action and shorten the line measure. Check each corner at the smallest preview.",
    }[format],
  };
}

/** Positions are screen shares. Velocities use the same axes and clock for both shots. */
export function editAt(a: Beat, b: Beat, art?: DirectionBrief["art"]) {
  const boundary = a.end;
  const plain = { boundary, picture: "cut", sound: "sync", audioFrame: boundary };
  if (boundary !== b.start || !a.shot || !b.shot)
    return { ...plain, reason: "Missing adjacent shot evidence. Keep each source intact." };
  const left = a.shot,
    right = b.shot;
  const distance = Math.hypot(left.exit[0] - right.entry[0], left.exit[1] - right.entry[1]);
  const v = left.outMotion,
    w = right.inMotion;
  const speed = v ? Math.hypot(...v) : 0,
    next = w ? Math.hypot(...w) : 0;
  const cosine = v && w && speed * next > 0 ? (v[0] * w[0] + v[1] * w[1]) / (speed * next) : 0;
  const matched =
    distance <= 0.18 &&
    cosine > 0.85 &&
    Math.min(speed, next) > 0.01 &&
    Math.min(speed, next) >= 0.6 * Math.max(speed, next);
  const same = left.subject === right.subject;
  const shape = left.shape && left.shape === right.shape && distance <= 0.12;
  const picture = matched
    ? "on-action"
    : shape
      ? "shape-match"
      : same && distance <= 0.1 && left.size !== right.size
        ? "sightline"
        : "cut";
  const handle = Math.min(left.audioHandle ?? 0, a.end - a.start - a.hold, b.end - b.start - b.hold);
  const split = handle > 0 && art?.sound !== "silent" && art?.sound !== "score";
  const offset = split ? (left.dialogue === "lead" ? -handle : left.dialogue === "trail" ? handle : 0) : 0;
  return {
    boundary,
    picture,
    sound: offset < 0 ? "J" : offset > 0 ? "L" : "sync",
    audioFrame: boundary + offset,
    focusTravel: Number(distance.toFixed(3)),
    reason: matched
      ? "Direction, speed and focus agree. Cut within the action."
      : shape
        ? "Hold the matched outline through the swap."
        : picture === "sightline"
          ? "Keep the subject anchored across the scale change."
          : distance > 0.45
            ? "Rehearse the attention jump before adding movement."
            : same && left.size === right.size
              ? "Check for an unintended jump cut. Try a reaction or stay on the original."
              : "Compare the plain cut first.",
  };
}

export function craftPlan(book: Playbook, brief: DirectionBrief) {
  const start = startingCraft(book, brief.format);
  const items = new Map(readCatalogue().items.map((item) => [item.id, item]));
  const starter = starterFor(book, brief.format)?.blocks ?? [];
  const avoid = new Set(brief.art?.avoid);
  const shots = brief.beats.map((beat, index) => {
    const family = beat.shot?.family ?? start.family;
    const profile = disciplines[family];
    const rejected: { id: string; reason: string }[] = [];
    const ids = beat.block
      ? [beat.block]
      : [...new Set(beat.shot ? [...profile.blocks, ...starter] : [...starter, ...profile.blocks])];
    const options = ids
      .flatMap((id) => {
        const item = items.get(id);
        const reject = (reason: string) => {
          rejected.push({ id, reason });
          return [];
        };
        if (!item || !item.formats.includes(brief.format)) return reject("format");
        if (avoid.has(id)) return reject("excluded");
        if (item.shotTechnique?.experiment) return reject("requires project experiment");
        if (item.sparing && !beat.block) return reject("explicit intent required");
        if (item.overlay?.needsSubject && !beat.shot?.matte) return reject("confirm subject track and matte");
        if ((item.category === "data" || item.category === "ui" || item.overlay?.ui) && !beat.shot?.evidence)
          return reject("link evidence first");
        if (brief.art?.motion === "still" && ["transitions", "camera", "kinetic", "effects"].includes(item.category))
          return reject("locked picture");
        const surface = isCutPresentation(id)
          ? "timeline-cut"
          : item.category === "captions"
            ? "caption-profile"
            : item.overlay || (OVERLAY_CATEGORIES as readonly string[]).includes(item.category)
              ? "overlay"
              : "composition";
        if (book.route.kind === "footage" && surface === "composition" && !beat.block)
          return reject("requires a separate rendered plate");
        const free = beat.end - beat.start - beat.hold;
        if (isCutPresentation(id) && free < CUT_PRESENTATIONS[id].minFrames)
          return reject("insufficient movement time");
        const form = lightFormKinds.find((f) => id === "light-form-" + f);
        const treatment = kinds.find((k) => id === "optical-" + k);
        const palette = brief.art?.palette;
        const headline = beat.shot?.headline;
        if (treatment === "type" && !headline) return reject("supply the approved shot headline");
        if (treatment && free < 18) return reject("reserve at least 18 movement frames");
        const optical = treatment
          ? {
              ...opticalStock(treatment),
              ...(palette ? { ground: palette.background, body: palette.accent, accent: palette.text } : {}),
              holdFrames: beat.hold,
              push: brief.art?.motion === "kinetic" ? 0.16 : 0.05,
              ...(beat.shot?.kick && brief.art?.sound === "score" ? { beatDrive: 0.48, kick: beat.shot.kick } : {}),
              ...(treatment === "type" && headline
                ? { label: headline, scale: 0.91 }
                : { focus: Math.min(0.42, Math.max(-0.42, ((beat.shot?.entry[0] ?? 0.5) - 0.5) * 1.2)) }),
              energy: brief.art?.motion === "restrained" ? 0.32 : brief.art?.motion === "kinetic" ? 0.88 : 0.65,
            }
          : undefined;
        const cue = item.cues.find(
          (c) => c.kind === "land" || c.kind === "reveal" || c.kind === "hit" || c.kind === "peak",
        );
        return [
          {
            id,
            surface,
            ...(optical
              ? {
                  template: { id: "scene.optical", version: 1, props: optical },
                  renderer: treatment === "glass" ? "three" : "webgl2",
                  guide: "docs/optical-lab.md",
                  checkLoop: [beat.start, beat.end - 1],
                  ...(treatment === "type"
                    ? { confirm: "Verify the literal headline and glyph coverage before rendering." }
                    : {}),
                }
              : {}),
            ...(form
              ? {
                  peakFrame: beat.start + Math.floor((beat.end - beat.start) / 2),
                  template: {
                    id: "scene.light-form",
                    version: 1,
                    props: {
                      ...lightFormStock(form),
                      ...(palette ? { ground: palette.background, ink: palette.accent, glint: palette.text } : {}),
                    },
                  },
                }
              : {}),
            ...(item.overlay ? { layers: item.overlay.layers } : {}),
            ...(cue && !form && !optical ? { defaultCue: cue.frame } : {}),
            ...(item.sparing ? { justify: item.sparing } : {}),
          },
        ];
      })
      .slice(0, 3);
    const following = brief.beats[index + 1];
    return {
      beat: beat.id,
      family,
      focus: beat.focus,
      options,
      rejected,
      control: beat.fallback,
      inspect: profile.inspect,
      guide: "docs/" + profile.guide + ".md",
      sound: brief.art?.sound === "silent" ? "silence" : beat.sound,
      holdFrom: beat.end - beat.hold,
      checkFrames: [...new Set([beat.start, Math.max(beat.start, beat.end - beat.hold - 1), beat.end - 1])],
      ...(following ? { edit: editAt(beat, following, brief.art) } : {}),
    };
  });
  return { composition: start.composition, shots };
}
