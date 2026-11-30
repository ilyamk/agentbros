import { replaySchema, replayByteLimit, type Replay } from "../../../src/lib/console/replay";

const load = document.querySelector<HTMLInputElement>("#load")!;
const play = document.querySelector<HTMLButtonElement>("#play")!;
const seek = document.querySelector<HTMLInputElement>("#seek")!;
const clock = document.querySelector<HTMLOutputElement>("#clock")!;
const log = document.querySelector("#events")!;
const status = document.querySelector("#status")!;
let offsets: number[] = [];
let events: Replay["events"] = [];
let frame = 0;
let lastEnd = 0;
let selected = Number.NaN;
function draw(time: number) {
  seek.value = String(Math.round(time));
  clock.value = (time / 1000).toFixed(2) + " s";
  const next = offsets.findIndex((offset) => offset > time);
  const end = next < 0 ? offsets.length : next;
  if (selected === end) return;
  selected = end;
  log.textContent = events
    .slice(Math.max(0, end - 16), end)
    .map((event) => `${event.at}  ${event.action}  ${event.target}  ${event.state}  ${event.actor}  [${event.id}]`)
    .join("\n");
}
function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
  play.textContent = "Play";
}
load.addEventListener("change", async () => {
  const file = load.files?.[0];
  if (!file) return;
  pause();
  try {
    if (file.size > replayByteLimit) throw new Error("Replay exceeds 8 MiB.");
    const input = JSON.parse(await file.text());
    if (load.files?.[0] !== file) return;
    events = replaySchema.parse(input?.metadata?.replay ?? input).events;
    const start = Date.parse(events[0]!.at);
    offsets = events.map((event) => Date.parse(event.at) - start);
    lastEnd = offsets.at(-1)!;
    seek.max = String(lastEnd);
    seek.disabled = false;
    play.disabled = lastEnd === 0;
    selected = Number.NaN;
    draw(0);
    status.textContent = `${events.length} recorded transitions. Playback follows recorded elapsed time.`;
  } catch {
    if (load.files?.[0] !== file) return;
    status.textContent = "Could not open this replay. Use the JSON produced by the journal adapter.";
  }
});
seek.addEventListener("input", () => {
  pause();
  draw(Number(seek.value));
});
play.addEventListener("click", () => {
  if (frame) {
    pause();
    return;
  }
  const start = Number(seek.value) === lastEnd ? 0 : Number(seek.value);
  const now = performance.now();
  const tick = (stamp: number) => {
    const time = Math.min(lastEnd, Math.max(start, start + stamp - now));
    draw(time);
    if (time >= lastEnd) pause();
    else frame = requestAnimationFrame(tick);
  };
  play.textContent = "Pause";
  frame = requestAnimationFrame(tick);
});
