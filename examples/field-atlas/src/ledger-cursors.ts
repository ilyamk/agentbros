import { clamp, mix, smooth, type Stage } from "./core";

type Action = "read" | "link" | "run" | "check" | "write";
interface Stop {
  target: HTMLElement;
  x: number;
  y: number;
  note: string;
}
interface Job {
  name: string;
  action: Action;
  colour: string;
  offset: number;
  stops: Stop[];
}
interface Targets {
  sheet: HTMLElement;
  cards: HTMLButtonElement[];
  records: Stage[];
  wire: HTMLElement;
  counters: HTMLElement[];
  log: HTMLElement;
  commands: HTMLElement;
  output: HTMLElement;
}

function at(target: HTMLElement, note: string, x = 0.28, y = 0.55): Stop {
  return { target, note, x, y };
}

export function ledgerCursors({ sheet, cards, records, wire, counters, log, commands, output }: Targets) {
  const card = (index: number, selector: string) => cards[index].querySelector<HTMLElement>(selector)!;
  const jobs: Job[] = [
    { name: "Reader", action: "read", colour: "#eceee5", offset: 0.21, stops: [] },
    { name: "Router", action: "link", colour: "#b49aff", offset: 0.42, stops: [] },
    { name: "Runner", action: "run", colour: "#d9ddfc", offset: 0.64, stops: [] },
    { name: "Review", action: "check", colour: "#c2c1ab", offset: 0.18, stops: [] },
    { name: "Scribe", action: "write", colour: "#d2b5ea", offset: 0.83, stops: [] },
  ];
  records.forEach((record, i) => {
    const instrument = card(i, ".instrument");
    if (i % 3 === 0) {
      jobs[0].stops.push(
        at(card(i, "b"), record.label),
        at(instrument, record.dependencies[0] ?? record.agent, 0.36, 0.76),
      );
    }
    if (i % 3 === 1) {
      jobs[1].stops.push(
        at(wire, record.id, 0.74, (i + 0.5) / records.length),
        at(instrument, record.agent, 0.58, 0.78),
      );
    }
    if (record.tools.length && (i % 3 === 2 || record.id === "build")) {
      jobs[2].stops.push(at(card(i, "b"), record.label), at(commands, record.tools[0], 0.42, 0.6));
    }
    if (record.gate !== "none" && i % 2 === 0) {
      jobs[3].stops.push(
        at(card(i, "small"), record.gate + " gate"),
        at(counters[1], record.outputCount + " outputs", 0.63, 0.57),
      );
    }
    if (i % 3 === 2) {
      jobs[4].stops.push(at(card(i, "em"), record.agent), at(log, record.id + " / " + record.agent, 0.13, 0.84));
    }
  });
  jobs[3].stops.push(at(output, "Remaining outputs", 0.48, 0.55));
  const layer = document.createElement("div");
  layer.className = "cursor-layer";
  layer.setAttribute("aria-hidden", "true");
  sheet.append(layer);
  const actors = jobs.map((job) => {
    const pointer = document.createElement("div");
    pointer.className = "agent-pointer";
    pointer.dataset.action = job.action;
    pointer.style.setProperty("--agent", job.colour);
    const caption = document.createElement("span");
    caption.textContent = job.name;
    pointer.append(caption);
    const effect = document.createElement("div");
    effect.className = "agent-work";
    effect.dataset.action = job.action;
    effect.style.setProperty("--agent", job.colour);
    layer.append(effect, pointer);
    return { job, pointer, effect };
  });
  let width = 0,
    height = 0;
  const boxes = new Map<HTMLElement, { x: number; y: number; w: number; h: number }>();
  function measure() {
    const area = layer.getBoundingClientRect();
    width = area.width;
    height = area.height;
    boxes.clear();
    for (const job of jobs)
      for (const stop of job.stops) {
        if (boxes.has(stop.target)) continue;
        const rect = stop.target.getBoundingClientRect();
        boxes.set(stop.target, { x: rect.x - area.x, y: rect.y - area.y, w: rect.width, h: rect.height });
      }
  }
  function location(stop: Stop) {
    const box = boxes.get(stop.target)!;
    return { x: box.x + box.w * stop.x, y: box.y + box.h * stop.y };
  }
  function draw(time: number, duration: number) {
    actors.forEach(({ job, pointer, effect }, i) => {
      const count = job.stops.length;
      const elapsed = (time / duration) * count + job.offset;
      const visit = Math.floor(elapsed) % count,
        phase = elapsed % 1;
      const stop = job.stops[visit];
      const previous = job.stops[(visit + count - 1) % count];
      const a = location(previous),
        b = location(stop);
      const travel = smooth(clamp(phase / 0.4));
      const work = clamp((phase - 0.4) / 0.48);
      const bow = Math.sin(Math.PI * travel) * Math.min(34, Math.hypot(b.x - a.x, b.y - a.y) * 0.1) * (i % 2 ? 1 : -1);
      const box = boxes.get(stop.target)!;
      const sweep = job.action === "read" ? Math.min(box.w * 0.35, 64) * work : 0;
      // Start each departure at the end of the previous text selection.
      const priorSweep = job.action === "read" ? Math.min(boxes.get(previous.target)!.w * 0.35, 64) : 0;
      const x = clamp(mix(a.x + priorSweep, b.x, travel) + bow + sweep, 1, width - 14);
      const y = clamp(mix(a.y, b.y, travel) - bow * 0.55, 1, height - 20);
      pointer.style.transform = `translate3d(${x}px,${y}px,0)`;
      pointer.classList.toggle("face-left", x > width - 78);
      pointer.classList.toggle("working", phase >= 0.4 && phase < 0.88);
      effect.hidden = phase < 0.4 || phase > 0.95;
      if (effect.hidden) return;
      effect.style.left = clamp(b.x - 4, 0, Math.max(0, width - 112)) + "px";
      effect.style.top = clamp(b.y - 15, 1, height - 17) + "px";
      if (job.action === "read") {
        effect.style.width = Math.max(3, sweep + 4) + "px";
        effect.style.top = b.y - 4 + "px";
      } else {
        const note =
          job.action === "write" || job.action === "run"
            ? stop.note.slice(0, Math.ceil(work * stop.note.length))
            : stop.note;
        effect.textContent = (job.action === "check" && work > 0.55 ? "✓ " : job.action === "link" ? "↳ " : "") + note;
      }
    });
  }
  return { measure, draw };
}
