import { unitTrayEndFrame } from "../../motion/library/data/unit-tray-plan";
import { selectFilmStyle } from "../film-styles/catalogue";
import type { FilmStyleCard } from "../../types/film-styles";
import { getStyle } from "../../motion/library/styles";
import { RecipeRequestSchema, type RecipeRequest } from "../../types/recipes";
import { ProjectConfigSchema, type ProjectConfig, type Scene } from "../../types/video";
import { TemplateInstanceSchema } from "../../types/templates";
import type { StyleProfileId } from "../../types/templates";
import { STYLE_PROFILES } from "./styles";
import { compileTimeline } from "../timeline";
import { findExperiment } from "../experiments/registry";
import { TEMPLATE_REGISTRY } from "./registry";
import { CliErrorObject } from "../cli";
import { RECIPE_EDITIONS, editorialPlan, type RecipeBinding } from "./editorial";
export const RECIPES = [
  {
    id: "social-hook",
    title: "Social curiosity → payoff",
    durationSec: 20,
    style: "ugc-direct",
    beats: ["hook", "setup", "demonstration", "payoff", "loop"],
    purposes: [
      "Make a precise promise",
      "Give needed context",
      "Show the mechanism",
      "Deliver the promised insight",
      "Resolve or return to opening",
    ],
  },
  {
    id: "ad-direct",
    title: "Direct-response creative",
    durationSec: 30,
    style: "ugc-direct",
    beats: ["hook", "problem", "demo", "proof", "cta"],
    purposes: [
      "Audience-specific friction",
      "Show the lived problem",
      "Demonstrate the solution",
      "Verified outcome, no invented metric",
      "One explicit next action",
    ],
  },
  {
    id: "product-demo",
    title: "Readable product demonstration",
    durationSec: 30,
    style: "minimal-product",
    beats: ["hook", "context", "workflow", "benefit", "cta"],
    purposes: [
      "State a concrete job",
      "Show the starting state",
      "One real interaction",
      "Connect evidence to benefit",
      "One next action",
    ],
  },
  {
    id: "educational-explainer",
    title: "Concept → worked example → recap",
    durationSec: 180,
    style: "educational-editorial",
    beats: ["question", "definition", "example", "application", "recap"],
    purposes: [
      "Ask a useful question",
      "Explain prerequisite concept",
      "Work a concrete sourced example",
      "Let the viewer apply it",
      "Recap causal chain",
    ],
  },
  {
    id: "youtube-chapter",
    title: "YouTube chapter",
    durationSec: 180,
    style: "educational-editorial",
    beats: ["promise", "context", "explanation", "evidence", "recap"],
    purposes: [
      "State chapter outcome",
      "Connect to prior knowledge",
      "Develop one argument",
      "Prove or qualify the argument",
      "Recap and bridge",
    ],
  },
  {
    id: "documentary-story",
    title: "Evidence-led documentary",
    durationSec: 45,
    style: "documentary",
    beats: ["question", "context", "evidence", "interpretation", "resolution"],
    purposes: [
      "Open the central question",
      "Establish time/place",
      "Identify source and uncertainty",
      "Distinguish inference from fact",
      "Resolve the question",
    ],
  },
  {
    id: "music-motion",
    title: "Planned music motion",
    durationSec: 30,
    style: "music-led",
    beats: ["motif", "build", "accent", "variation", "resolve"],
    purposes: [
      "Introduce the visual motif",
      "Build intentional density",
      "Land the planned beat accent",
      "Change one visual parameter",
      "Complete or loop the motif",
    ],
  },
] as const;
export const PROOF_SCENES = TEMPLATE_REGISTRY.filter(({ id }) =>
  ["scene.product-walkthrough", "scene.worked-example", "scene.metric"].includes(id),
);
const proofRecipes = ["ad-direct", "product-demo", "educational-explainer", "youtube-chapter"];
const SELF_CONTAINED_TEMPLATES = new Set([
  "text.word-reveal",
  "text.scale-emphasis",
  "text.line-reveal",
  "scene.optical",
  "scene.light-form",
  "scene.hook",
  "scene.metric",
  "scene.physical-data",
]);

/** One visual argument per beat. Keep source-backed shots free of extra typography. */
function titleTreatment(id: string, headline: string, entrance: "fade" | "scale", quiet: boolean, duration: number) {
  const words = headline.trim().split(/\s+/u);
  const staggerSec = Math.min(0.12, Math.max(0.03, (duration - 20) / (30 * words.length)));
  if (quiet || ["evidence", "proof", "resolution", "recap", "definition", "context", "cta", "resolve"].includes(id))
    return TemplateInstanceSchema.parse({
      id: "text.clip-reveal",
      version: 1,
      props: { text: headline, direction: "left" },
    });
  if (["question", "explanation", "interpretation", "application", "setup", "build"].includes(id)) {
    const lines = headline
      .split(/\n/u)
      .map((s) => s.trim())
      .filter(Boolean);
    return TemplateInstanceSchema.parse({
      id: "text.line-reveal",
      version: 1,
      props: { lines: lines.length && lines.length <= 5 ? lines : [headline] },
    });
  }
  const accent = id === "accent" || id === "payoff" || (entrance === "scale" && id === "hook");
  return TemplateInstanceSchema.parse({
    id: accent ? "text.scale-emphasis" : "text.word-reveal",
    version: 1,
    props: { text: headline, staggerSec },
  });
}

export function buildRecipe(input: RecipeRequest): {
  request: ReturnType<typeof RecipeRequestSchema.parse>;
  project: ProjectConfig;
  durationInFrames: number;
  productionReady: false;
  findings: string[];
  beatPurposes: Record<string, string>;
  proofScenes?: typeof PROOF_SCENES;
  proofs?: { beat: string; source: string; template: string }[];
  proofGuidance?: string;
  filmStyle?: FilmStyleCard;
  editorial?: {
    edition: "short" | "long";
    language: string;
    quiet: boolean;
    soundtrack?: { source: string; volume: number };
    beats: { id: string; startFrame: number; endFrame: number; readingHoldFrames?: number }[];
    bindings: RecipeBinding[];
    beatGrid?: { frame: number; beat: number; downbeat: boolean }[];
  };
} {
  const parsed = RecipeRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `Invalid recipe request: ${parsed.error.message}`,
    });
  }
  const request = parsed.data,
    recipe = RECIPES.find((r) => r.id === request.recipeId)!;
  if (request.experiment && !proofRecipes.includes(request.recipeId))
    throw new CliErrorObject({
      code: "VALIDATION",
      message: "Proof scenes apply to product or educational recipes.",
    });
  if (
    new Set(request.beats.map((b) => b.id)).size !== request.beats.length ||
    request.beats.some((b) => !(recipe.beats as readonly string[]).includes(b.id))
  )
    throw new CliErrorObject({
      code: "VALIDATION",
      message: "Recipe beat overrides must have unique registered IDs.",
    });
  const proofs = request.beats.flatMap(({ id, template, proofSource }) => {
    if (!proofSource) return [];
    if (!request.experiment || !template || !PROOF_SCENES.some((scene) => scene.id === template.id))
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Beat ${id} needs proof-scenes@1 and a supported proof template to record its source.`,
      });
    return [{ beat: id, source: proofSource, template: template.id }];
  });
  const profile = STYLE_PROFILES[request.styleProfile ?? (recipe.style as StyleProfileId)];
  const filmStyle = request.styleCard ? selectFilmStyle(request.styleCard) : undefined;
  const preset = filmStyle ? getStyle(filmStyle.preset) : undefined;
  const fps = 30,
    edition = RECIPE_EDITIONS[request.recipeId];
  if (
    !request.editorial &&
    request.beats.some((beat) => beat.mediaSlot || beat.evidence || beat.readingHoldSec || beat.transition)
  )
    throw new CliErrorObject({
      code: "VALIDATION",
      message: "Use an editorial edition to configure slots, evidence, reading holds or shot transitions.",
    });
  const direction = request.editorial ? editorialPlan(request, recipe.beats, fps) : undefined;
  const targetFrames = Math.round((request.durationSec ?? recipe.durationSec) * fps);
  const weights = edition.weights;
  const total = weights.reduce((sum, w) => sum + w, 0);
  const boundary = (index: number) =>
    Math.round((targetFrames * weights.slice(0, index).reduce((sum, w) => sum + w, 0)) / total);
  const scenes: Scene[] = recipe.beats.map((id, index) => {
    const override = request.beats.find((b) => b.id === id);
    const media = direction
      ? direction.mediaFor(override)
      : !override?.selfContained && request.media.length
        ? request.media[index % request.media.length]
        : undefined;
    const timing = direction?.timing.get(id);
    if (override?.selfContained && (!override.template || !SELF_CONTAINED_TEMPLATES.has(override.template.id)))
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Beat ${id} needs an explicit typography or data template when marked self-contained.`,
      });
    const template = override?.template;
    if (override?.selfContained && template?.id === "text.word-reveal") {
      const { text, accentWordIndex } = template.props;
      if (accentWordIndex !== undefined && !text.split(/\s+/)[accentWordIndex])
        throw new CliErrorObject({
          code: "VALIDATION",
          message: `Beat ${id}: accentWordIndex must identify a word in the supplied text.`,
        });
    }
    const headline = override?.headline ?? (direction ? request.topic : `${request.topic} — ${id}`);
    const transitionToNext = timing?.transition ?? (edition.fadeAfter.includes(index) ? "fade" : "cut");
    const durationInFrames =
      timing?.duration ??
      (override?.durationSec === undefined
        ? boundary(index + 1) - boundary(index) + (transitionToNext === "fade" ? 12 : 0)
        : Math.round(override.durationSec * fps));

    if (direction && media?.kind === "video" && template && "imageUrl" in template.props)
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Beat ${id} uses an image-only template. Supply a still for this slot.`,
      });
    if (
      override?.template?.id === "scene.physical-data" &&
      unitTrayEndFrame(override.template.props) >= durationInFrames - (transitionToNext === "fade" ? 12 : 0)
    )
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Extend beat ${id} so the final physical count settles before the transition.`,
      });
    return {
      id,
      text: override?.text ?? "",
      headline,
      subtext: recipe.purposes[index],
      visualType: media ? (media.kind === "video" ? "video" : "photo") : "title",
      ...(media ? { imageUrl: media.source } : {}),
      template:
        override?.template ??
        (media
          ? undefined
          : titleTreatment(
              id,
              headline,
              profile.entrance,
              !!direction?.settings.quiet || direction?.settings.art?.motion === "still",
              durationInFrames,
            )),
      durationInFrames,
      transitionToNext,
      ...(transitionToNext === "fade" ? { transitionDurationFrames: 12 } : {}),
    };
  });
  const project = ProjectConfigSchema.parse({
    name: `[ANIMATIC] ${request.topic}`,
    productName: request.topic,
    tagline: recipe.title,
    formats: [...new Set(request.formats)],
    colors: direction?.settings.art?.palette ?? preset?.palette ?? profile.colors,
    musicVolume: direction?.settings.soundtrack?.volume ?? 0,
    musicPrompt: "Plan music after the edit direction is approved",
    scenes,
  });
  const compiled = compileTimeline(project.scenes, { fps });
  const findings = [
    ...(direction?.findings ?? []),
    "Draft: no generated/recorded voiceover",
    direction?.settings.soundtrack ? "Draft: review the supplied soundtrack and mix" : "Draft: no approved music/mix",
    ...(request.media.length < 2 ? ["Supply at least two approved visual assets for production"] : []),
    "Confirm claims, script, timing and QA before production",
  ];
  return {
    request,
    project,
    durationInFrames: compiled.durationInFrames,
    ...(direction
      ? {
          editorial: {
            edition: direction.settings.edition,
            language: direction.settings.language,
            quiet: direction.settings.quiet,
            ...(direction.settings.soundtrack ? { soundtrack: direction.settings.soundtrack } : {}),
            bindings: direction.bindings,
            beats: compiled.entries.map((entry) => {
              const readingHoldFrames = direction.timing.get(entry.scene.id)?.readingHold;
              return {
                id: entry.scene.id,
                startFrame: entry.startFrame,
                endFrame: entry.startFrame + entry.durationInFrames - entry.transitionFrames,
                ...(readingHoldFrames === undefined ? {} : { readingHoldFrames }),
              };
            }),
            ...(direction.beatGrid ? { beatGrid: direction.beatGrid } : {}),
          },
        }
      : {}),
    productionReady: false,
    findings,
    ...(request.experiment
      ? { proofScenes: PROOF_SCENES, proofs, proofGuidance: findExperiment(request.experiment)!.instruction }
      : {}),
    ...(filmStyle ? { filmStyle } : {}),
    beatPurposes: Object.fromEntries(recipe.beats.map((id, i) => [id, recipe.purposes[i]])),
  };
}
