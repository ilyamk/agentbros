import assert from "node:assert/strict";
import test from "node:test";
import { MotionPlanSchema } from "../src/types/creative";
import { carryTrackSchema } from "../src/types/visual-continuity";
import { checkCarryMotion } from "../src/lib/film/plan-check";
import { editorialShortlist } from "../src/lib/fx/grammar";
import { readCatalogue } from "../src/lib/library/catalogue";
import { carryIssues, carryTrackPose, rankMotionMatches } from "../src/motion/library/transitions/carry-track";
import { motionMatchPose } from "../src/motion/library/transitions/continuity-math";
import { contourArea, depthCell, liquidContour } from "../src/motion/library/transitions/continuity-studies-plan";
import { redDotFrame } from "../src/motion/library/transitions/red-dot-plan";
import { radialExposureScales } from "../src/motion/library/transitions/ZoomThrough";
import { OPTICAL_TAKES, opticalPlanSchema, opticalPose, opticalTake } from "../src/motion/library/camera/optical-track";

const portrait = { width: 1080, height: 1920 };
const wide = { width: 1920, height: 1080 };
const track = carryTrackSchema.parse({
  intent: "continue",
  durationFrames: 24,
  format: "vertical",
  from: {
    subjectId: "point",
    sourceFrame: 1210,
    rect: { x: 0.19, y: 0.24, width: 0.1, height: 0.1 },
    velocity: { x: 0.25, y: 0 },
  },
  to: {
    subjectId: "point",
    sourceFrame: 286,
    rect: { x: 0.59, y: 0.29, width: 0.15, height: 0.15 },
    velocity: { x: 0.25, y: 0 },
    rotation: 20,
  },
  fallback: "cut",
});

const near = (value: number, expected: number, tolerance = 1e-6) =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} ≈ ${expected}`);
const centreX = ({ rect }: ReturnType<typeof carryTrackPose>) => rect.x + rect.width / 2;

test("carry anchors use a shared output clock, preserve identity and preserve endpoint tangents", () => {
  const first = carryTrackPose(track, 0, 24, 30, portrait);
  const last = carryTrackPose(track, 24, 24, 30, portrait);
  near(first.rect.x, 205.2);
  near(last.rect.x, 637.2);
  near(first.velocity.x, 9);
  near(first.velocity.y, 0);
  near(last.rotation, 20);
  near(centreX(carryTrackPose(track, 0.0001, 24, 30, portrait)) - centreX(first), 0.0009, 1e-7);
  near(centreX(last) - centreX(carryTrackPose(track, 23.9999, 24, 30, portrait)), 0.0009, 1e-7);
  assert.deepEqual(carryIssues(track, 24, 30, portrait), []);
  assert.equal(carryTrackSchema.safeParse({ ...track, to: { ...track.to, subjectId: "other" } }).success, false);
  assert.equal(carryTrackSchema.safeParse({ ...track, to: { ...track.to, depth: "behind-matte" } }).success, false);
  assert.equal(
    carryTrackSchema.safeParse({ ...track, from: { ...track.from, rect: { ...track.from.rect, x: 0.95 } } }).success,
    false,
  );
});

test("carry advice distinguishes a deliberate stop and an unintentional direction change", () => {
  const changed = carryTrackSchema.parse({
    ...track,
    to: { ...track.to, velocity: { x: 0.04, y: -0.12 }, tracking: { confidence: 0.3 } },
  });
  assert.deepEqual(carryIssues(changed, 24, 30, portrait).slice(0, 3), [
    "low-confidence",
    "speed-change",
    "heading-change",
  ]);
  const stop = carryTrackSchema.parse({
    ...changed,
    intent: "stop",
    to: { ...changed.to, tracking: { confidence: 0.3, manual: true } },
  });
  assert.deepEqual(carryIssues(stop, 24, 30, portrait), []);
});

const shot = (id: string, startFrame: number, extra: Record<string, unknown> = {}) => ({
  id,
  startFrame,
  durationFrames: 35,
  intent: "Read the proof",
  subject: "Point",
  framing: "Wide",
  camera: "Locked",
  composition: "Point on paper",
  entrance: "Cut",
  exit: "Continue its arc",
  curve: "drift",
  route: "remotion",
  ...extra,
});
const planOf = (shots: unknown[]) =>
  MotionPlanSchema.parse({ schemaVersion: 1, projectId: "motion-fixture", fps: 30, shots });

test("structured carry only adds advisory to the authored seam", () => {
  const plan = planOf([
    shot("one", 0, { carry: "the sketched point follows the arc", carryMotion: track }),
    shot("two", 35),
  ]);
  assert.deepEqual(
    checkCarryMotion(plan).map((finding) => [finding.dimension, finding.status, finding.shotIds]),
    [["carry-motion", "pass", ["one", "two"]]],
  );
  const last = planOf([shot("alone", 0, { carryMotion: track })]);
  assert.match(checkCarryMotion(last)[0]!.message, /no-next-shot/);
  assert.deepEqual(checkCarryMotion(planOf([shot("legacy", 0)])), []);
});

test("One Red Dot reaches the precise sun anchor in every cut and layout", () => {
  for (const stage of [wide, portrait]) {
    const title = { x: stage.width * 0.86, y: stage.height * 0.55 };
    for (const edit of ["carry", "straight", "match"] as const) {
      const before = redDotFrame(29, stage.width, stage.height, edit, title);
      const next = redDotFrame(113, stage.width, stage.height, edit, title);
      assert.equal(before.dot.x, title.x);
      assert.equal(before.dot.y, title.y);
      assert.equal(next.plate.width, stage.width);
      assert.equal(next.plate.height, stage.height);
      assert.equal(next.complete, true);
      assert.deepEqual(next, redDotFrame(113, stage.width, stage.height, edit, title));
      if (edit === "match") {
        const outgoing = redDotFrame(112, stage.width, stage.height, edit, title);
        near(outgoing.dot.x, next.dot.x);
        near(outgoing.dot.y, next.dot.y);
        near(outgoing.dot.radius, next.dot.radius);
      }
    }
  }
});

test("camera take tracks validate, keep a near plane and key defocus and lens independently", () => {
  const signatures = new Set<string>();
  for (const take of OPTICAL_TAKES) {
    const lens = opticalPlanSchema.parse(opticalTake(take));
    const samples = [0, 51.5, 92, 119].map((frame) => opticalPose(frame, 1080, lens));
    signatures.add(JSON.stringify(samples));
    assert.deepEqual(opticalPose(51.5, 1080, lens), samples[1]);
    assert.ok(samples.every(({ pose, lens }) => lens.focal - 0.28 * 1080 - pose.dolly >= 0.16 * 1080 - 1e-6));
  }
  assert.equal(signatures.size, OPTICAL_TAKES.length);
  const independent = opticalPlanSchema.parse({
    path: [
      { x: 0, y: 0, dolly: 0 },
      { x: 0, y: 0, dolly: 0 },
    ],
    travel: [
      { at: 0, value: 0 },
      { at: 6, value: 1 },
    ],
    focal: [
      { at: 0, value: 2 },
      { at: 6, value: 3 },
    ],
    focus: [
      { at: 0, value: 0.1 },
      { at: 6, value: 0.1 },
    ],
  });
  near(opticalPose(6, 1000, independent).lens.focal, 3000);
  near(opticalPose(6, 1000, independent).pose.focus, 100);
  const duplicate = {
    ...independent,
    focus: [
      { at: 0, value: 0.1 },
      { at: 0, value: 0.3 },
    ],
  };
  assert.equal(opticalPlanSchema.safeParse(duplicate).success, false);
});

test("radial samples share the authored centre scale and obey the far-edge pixel budget", () => {
  const range = radialExposureScales(4, 0.16, 12, 1080);
  assert.equal(range.length, 5);
  near(range[2]!, 4);
  near((range.at(-1)! - range[0]!) * 1080, 12);
  assert.deepEqual(radialExposureScales(1, 0, 12, 1080), [1]);
});

test("experimental liquid silhouettes conserve planned area and the depth grid lands registered", () => {
  const from = contourArea(liquidContour(0));
  const to = contourArea(liquidContour(1));
  for (const t of [0.2, 0.4, 0.5, 0.6, 0.8]) {
    near(contourArea(liquidContour(t)), from + (to - from) * t);
  }
  const row = [0, 1, 2].map((i) => depthCell(i, 1, wide.width, wide.height));
  near(row[1]!.x - row[0]!.x, row[2]!.x - row[1]!.x);
  assert.ok(row.every((card) => card.scale === 1 && card.rotate === 0 && card.y === row[0]!.y));
});

test("match candidates favour continued direction and a single motion envelope spans the seam", () => {
  const outgoing = { velocity: { x: 0.5, y: 0.25 }, area: 0.32, silhouette: 0.91, colour: [80, 51, 10] as const };
  const ranked = rankMotionMatches(outgoing, [
    { ...outgoing, id: "aligned" },
    { ...outgoing, id: "opposed", velocity: { x: -0.5, y: -0.25 } },
  ]);
  assert.deepEqual(
    ranked.map((candidate) => candidate.id),
    ["aligned", "opposed"],
  );
  assert.ok(ranked[0]!.confidence > ranked[1]!.confidence);
  const left = motionMatchPose(0.499999, 215, 45, wide.width, wide.height);
  const right = motionMatchPose(0.500001, 215, 45, wide.width, wide.height);
  near(left.x, right.x, 0.01);
  near(left.velocity, right.velocity, 0.01);
});

test("shortlist makes distinct, usable choices, declares missing evidence and honours an authored lock", () => {
  const catalogue = readCatalogue();
  assert.ok(catalogue);
  const plan = planOf([
    shot("no-source", 0, { function: "proof", editorial: { inputs: [], intensity: 3 } }),
    shot("with-source", 35, {
      function: "proof",
      editorial: { inputs: ["capture", "footage", "artwork", "subject-track", "matte"], intensity: 3 },
    }),
    shot("approved", 70, { function: "proof", blocks: ["type-lower-third"], editorial: { inputs: [], locked: true } }),
  ]);
  const snapshot = JSON.stringify(plan);
  const [need, offer, approved] = editorialShortlist(plan, catalogue.items);
  assert.ok(
    need!.blocked.some(({ block, reasons }) => block === "behind-headline-wall" && reasons.includes("missing matte")),
  );
  assert.equal(offer!.choices.length, 2);
  assert.equal(new Set(offer!.choices.map((choice) => choice.block)).size, 2);
  assert.ok(offer!.choices.some(({ requires }) => requires.includes("artwork")));
  assert.equal(approved!.locked, true);
  assert.deepEqual(approved!.existing, ["type-lower-third"]);
  assert.deepEqual(approved!.choices, []);
  assert.equal(approved!.control.action, "hold");
  assert.equal(JSON.stringify(plan), snapshot);
});
