export type Rect = { x: number; y: number; width: number; height: number };
export type MeasuredText = {
  /** Position in the page's stashed node list, for CDP font lookups. */
  index: number;
  text: string;
  /** Ink box per rendered line, clipped by masking ancestors. */
  lines: Rect[];
  /** Ink box per line, clipped only by masks inside the declared region. */
  regionLines: Rect[];
  region?: { name: string; rect: Rect };
  opacity: number;
  family: string;
  weight: string;
  fontSize?: number;
  style: string;
  names: string[];
  label: string;
  elementId: number;
  ancestorIds: number[];
  clipPath: boolean;
  /** Computed text-align and colour of the text's parent. */
  align: string;
  colour: string;
  /** Stable across frames: the nearest block-level ancestor's tag and text, so a split word's spans track as one element. */
  block: string;
  /** The nearest ancestor with its own opacity below 1 on this frame (its elementId), or null: texts under one fader enter as one. */
  fader: number | null;
  /** The nearest `data-overflow` ancestor's reason: a block declaring that this text crosses the stage or safe zone by design on this frame. */
  overflow?: string;
};
/** A computed style of a visible element larger than half a percent of the stage, as Chromium reports it. */
export type MeasuredStyle = { label: string; value: string };
/** Text with an opaque, non-text element painted over part of its ink, found by hit-testing points on each line. */
export type MeasuredOcclusion = {
  text: string;
  names: string[];
  textRect: Rect;
  occluder: { label: string; names: string[]; rect: Rect };
  /** Share of the sampled ink points the occluder covers. */
  share: number;
};
/** A near-black solid box with no text or media in it. `empty` is false when content is drawn over it: then it is a backdrop. */
export type MeasuredDarkBlock = { label: string; names: string[]; rect: Rect; colour: string; empty: boolean };
export type PageMeasurement = {
  texts: MeasuredText[];
  customFamilies: string[];
  gradients: MeasuredStyle[];
  backdrops: MeasuredStyle[];
  occlusions?: MeasuredOcclusion[];
  darkBlocks?: MeasuredDarkBlock[];
};

/**
 * Runs inside the composition page; serialised with toString(), so it must not
 * reference anything outside itself. Lists every visible text node with the box
 * its glyphs actually occupy, rather than the taller line box.
 */
export function measureVisibleText(stage: { width: number; height: number }): PageMeasurement {
  type Info = {
    opacity: number;
    id: number;
    ancestorIds: number[];
    style: CSSStyleDeclaration;
    clipPath: boolean;
    fader: number | null;
  };
  const seen = new Map<Element, Info>();
  let nextId = 0;
  const infoOf = (element: Element): Info => {
    const known = seen.get(element);
    if (known) return known;
    const style = getComputedStyle(element);
    const parent = element.parentElement ? infoOf(element.parentElement) : undefined;
    const id = nextId++;
    const info: Info = {
      opacity: Number(style.opacity) * (parent?.opacity ?? 1),
      id,
      fader: Number(style.opacity) < 0.999 ? id : (parent?.fader ?? null),
      ancestorIds: parent ? [parent.id, ...parent.ancestorIds] : [],
      style,
      clipPath:
        (style.clipPath !== "" && style.clipPath !== "none") ||
        (style.maskImage !== "" && style.maskImage !== "none") ||
        parent?.clipPath === true,
    };
    seen.set(element, info);
    return info;
  };
  const intersect = (a: Rect, b: Rect): Rect | undefined => {
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.width, b.x + b.width);
    const bottom = Math.min(a.y + a.height, b.y + b.height);
    return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : undefined;
  };
  const coversStage = (box: DOMRect) =>
    box.left <= 0 && box.top <= 0 && box.right >= stage.width && box.bottom >= stage.height;
  /** Masks between the text and `until`. A stage-sized clip is ignored: text cut off by the stage edge is a defect. */
  const clipLines = (lines: Rect[], from: Element, until: Element | null): Rect[] => {
    let current = lines;
    for (let element: Element | null = from; element && element !== until; element = element.parentElement) {
      const { overflowX, overflowY } = infoOf(element).style;
      if (overflowX === "visible" && overflowY === "visible") continue;
      const box = element.getBoundingClientRect();
      if (coversStage(box)) continue;
      const clip = { x: box.x, y: box.y, width: box.width, height: box.height };
      current = current.map((line) => intersect(line, clip)).filter((line): line is Rect => line !== undefined);
    }
    return current;
  };
  const canvas = document.createElement("canvas").getContext("2d");
  const inkLines = (range: Range, text: string, style: CSSStyleDeclaration): Rect[] => {
    const shown =
      style.textTransform === "uppercase"
        ? text.toUpperCase()
        : style.textTransform === "lowercase"
          ? text.toLowerCase()
          : text;
    if (canvas) {
      canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      canvas.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    }
    const metrics = canvas?.measureText(shown);
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0.5 && rect.height > 0.5);
    return rects.map((rect) => {
      if (!metrics || !metrics.fontBoundingBoxAscent)
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      const scaleY = rect.height / (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent);
      const top = rect.y + Math.max(0, metrics.fontBoundingBoxAscent - metrics.actualBoundingBoxAscent) * scaleY;
      const bottom =
        rect.y + Math.min(rect.height, (metrics.fontBoundingBoxAscent + metrics.actualBoundingBoxDescent) * scaleY);
      const vertical = { y: top, height: Math.max(1, bottom - top) };
      // Side bearings and trailing letter-spacing are only known for the whole string, so wrapped text keeps its advance box.
      if (rects.length > 1 || !metrics.width) return { x: rect.x, width: rect.width, ...vertical };
      const scaleX = rect.width / metrics.width;
      const left = rect.x - metrics.actualBoundingBoxLeft * scaleX;
      const right = rect.x + metrics.actualBoundingBoxRight * scaleX;
      return right > left
        ? { x: left, width: right - left, ...vertical }
        : { x: rect.x, width: rect.width, ...vertical };
    });
  };
  const transparent = (colour: string) => /^rgba\(.*,\s*0\)$/.test(colour) || colour === "transparent";
  const hiddenInk = (style: CSSStyleDeclaration) =>
    transparent(style.webkitTextFillColor || style.color) &&
    style.backgroundClip !== "text" &&
    parseFloat(style.webkitTextStrokeWidth || "0") === 0;
  const labelOf = (element: Element) => `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}`;
  const blockKey = (element: Element): string => {
    let block = element;
    for (let current: Element | null = element; current; current = current.parentElement) {
      const display = infoOf(current).style.display;
      if (!display.startsWith("inline") && display !== "contents") {
        block = current;
        break;
      }
    }
    return `${labelOf(block)}|${(block.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80)}`;
  };

  const texts: MeasuredText[] = [];
  const nodes: Node[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const text = node.textContent?.trim();
    if (!text || !parent || ["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "TITLE"].includes(parent.tagName)) continue;
    const info = infoOf(parent);
    if (info.opacity <= 0.01 || info.style.visibility !== "visible" || hiddenInk(info.style)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const ink = inkLines(range, text, info.style);
    const lines = clipLines(ink, parent, null);
    if (!lines.length) continue;
    const regionElement = parent.closest("[data-region]");
    const overflow = parent.closest("[data-overflow]")?.getAttribute("data-overflow")?.trim();
    const regionBox = regionElement?.getBoundingClientRect();
    const names: string[] = [];
    for (let element: Element | null = parent; element; element = element.parentElement)
      for (const name of [element.id, element.getAttribute("data-element"), element.getAttribute("data-region")])
        if (name) names.push(name);
    texts.push({
      index: nodes.length,
      text,
      lines,
      regionLines: regionElement ? clipLines(ink, parent, regionElement) : lines,
      ...(regionElement && regionBox
        ? {
            region: {
              name: regionElement.getAttribute("data-region") ?? "",
              rect: { x: regionBox.x, y: regionBox.y, width: regionBox.width, height: regionBox.height },
            },
          }
        : {}),
      opacity: info.opacity,
      family: info.style.fontFamily,
      weight: info.style.fontWeight,
      fontSize: parseFloat(info.style.fontSize),
      style: info.style.fontStyle,
      names,
      label: labelOf(parent),
      elementId: info.id,
      ancestorIds: info.ancestorIds,
      clipPath: info.clipPath,
      align: info.style.textAlign,
      colour: info.style.color,
      block: blockKey(parent),
      fader: info.fader,
      ...(overflow ? { overflow } : {}),
    });
    nodes.push(node);
  }
  (window as unknown as { __motionCheckNodes: Node[] }).__motionCheckNodes = nodes;
  const gradients: MeasuredStyle[] = [];
  const backdrops: MeasuredStyle[] = [];
  const minArea = stage.width * stage.height * 0.005;
  for (const element of document.body.querySelectorAll("*")) {
    const info = infoOf(element);
    const { backgroundImage, backdropFilter } = info.style;
    const webkitBackdrop = (info.style as unknown as { webkitBackdropFilter?: string }).webkitBackdropFilter;
    const backdrop =
      backdropFilter && backdropFilter !== "none"
        ? backdropFilter
        : webkitBackdrop && webkitBackdrop !== "none"
          ? webkitBackdrop
          : "";
    const gradient = backgroundImage.includes("gradient(");
    if ((!gradient && !backdrop) || info.opacity <= 0.05 || info.style.visibility !== "visible") continue;
    const box = element.getBoundingClientRect();
    const shown = intersect(
      { x: box.x, y: box.y, width: box.width, height: box.height },
      { x: 0, y: 0, width: stage.width, height: stage.height },
    );
    if (!shown || shown.width * shown.height < minArea) continue;
    if (gradient) gradients.push({ label: labelOf(element), value: backgroundImage });
    if (backdrop) backdrops.push({ label: labelOf(element), value: backdrop });
  }

  // Occlusion: what is painted over each text, by hit-testing points on its ink. Hit-testing skips `pointer-events: none`,
  // which changes no pixel, so it is switched off for the measurement.
  const occlusions: MeasuredOcclusion[] = [];
  const darkBlocks: MeasuredDarkBlock[] = [];
  const channels = (colour: string): number[] | undefined => {
    const match = /rgba?\(([^)]+)\)/.exec(colour);
    if (!match) return undefined;
    const parts = match[1]!
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    return [parts[0]!, parts[1]!, parts[2]!, parts.length > 3 ? parts[3]! : 1];
  };
  const SHAPES = new Set(["rect", "path", "circle", "ellipse", "polygon", "image"]);
  const MEDIA = new Set(["IMG", "VIDEO", "CANVAS"]);
  /** The solid colour an element paints, or "media" for pictures, or undefined when it paints nothing opaque. */
  const opaquePaint = (element: Element): string | undefined => {
    const info = infoOf(element);
    if (info.opacity < 0.9 || info.style.visibility !== "visible" || info.style.mixBlendMode !== "normal")
      return undefined;
    if (MEDIA.has(element.tagName)) return "media";
    if (element instanceof SVGElement) {
      if (!SHAPES.has(element.tagName.toLowerCase())) return undefined;
      if (element.tagName.toLowerCase() === "image") return "media";
      const fill = channels(info.style.fill);
      return fill && fill[3]! * Number(info.style.fillOpacity || "1") >= 0.9 ? info.style.fill : undefined;
    }
    // A url() picture paints; a gradient is often a fade edge or a sheen, so it is not counted as covering.
    if (/url\(/.test(info.style.backgroundImage)) return "media";
    const background = channels(info.style.backgroundColor);
    return background && background[3]! >= 0.9 ? info.style.backgroundColor : undefined;
  };
  const stageArea = stage.width * stage.height;
  const rectOf = (box: DOMRect): Rect => ({ x: box.x, y: box.y, width: box.width, height: box.height });
  const namesOf = (element: Element) =>
    [element.id, element.getAttribute("data-element"), element.getAttribute("data-region")].filter(
      (name): name is string => !!name,
    );
  const onStage = (x: number, y: number) => x >= 0 && y >= 0 && x < stage.width && y < stage.height;
  const pointerStyle = document.createElement("style");
  pointerStyle.textContent = "*, *::before, *::after { pointer-events: auto !important; }";
  document.head.appendChild(pointerStyle);
  try {
    for (const [index, item] of texts.entries()) {
      const owner = nodes[index]?.parentElement;
      if (!owner || item.opacity < 0.6) continue;
      const hits = new Map<Element, number>();
      let points = 0;
      for (const line of item.lines.slice(0, 6))
        for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9])
          for (const fy of [0.35, 0.65]) {
            const x = line.x + line.width * fx;
            const y = line.y + line.height * fy;
            if (!onStage(x, y)) continue;
            points++;
            for (const above of document.elementsFromPoint(x, y)) {
              if (above === owner || above.contains(owner)) break;
              if (owner.contains(above)) continue;
              if (!opaquePaint(above)) continue;
              // A box that holds words, or sits in a layer that does (a toast's icon, a card's swatch), is another label
              // or panel laid over this one on purpose (textOverlap's matter), not a cover.
              let layer: Element | null = above;
              let worded = false;
              while (layer && !layer.contains(owner)) {
                if ((layer.textContent ?? "").trim()) worded = true;
                layer = layer.parentElement;
              }
              if (worded) break;
              const box = above.getBoundingClientRect();
              // A stage-sized layer over a text is a later scene's ground: the text is simply not on screen.
              if (box.width * box.height >= stageArea * 0.9) break;
              hits.set(above, (hits.get(above) ?? 0) + 1);
              break;
            }
          }
      const worst = [...hits.entries()].sort((a, b) => b[1] - a[1])[0];
      if (!worst || !points) continue;
      const share = worst[1] / points;
      if (worst[1] < 2 || share < 0.1) continue;
      // A picture is hit-tested by its box, not its alpha: a bezel or frame over a whole label is the label's frame. Only
      // a picture over part of a text (a card half over a caption) is counted.
      if (worst[1] === points && opaquePaint(worst[0]) === "media") continue;
      const left = Math.min(...item.lines.map((line) => line.x));
      const top = Math.min(...item.lines.map((line) => line.y));
      // A hairline (a playhead, a rule) crossing a word hits a sample column but hides almost none of it.
      const inkArea = item.lines.reduce((sum, line) => sum + line.width * line.height, 0);
      const covered = item.lines.reduce((sum, line) => {
        const both = intersect(line, rectOf(worst[0].getBoundingClientRect()));
        return sum + (both ? both.width * both.height : 0);
      }, 0);
      if (!inkArea || covered < inkArea * 0.1) continue;
      occlusions.push({
        text: item.text,
        names: item.names,
        textRect: {
          x: left,
          y: top,
          width: Math.max(...item.lines.map((line) => line.x + line.width)) - left,
          height: Math.max(...item.lines.map((line) => line.y + line.height)) - top,
        },
        occluder: {
          label: labelOf(worst[0]),
          names: namesOf(worst[0]),
          rect: rectOf(worst[0].getBoundingClientRect()),
        },
        share: Math.round(share * 100) / 100,
      });
    }

    // Stray blocks: a near-black solid box, neither a ground nor a letterbox bar, holding no text or media.
    for (const element of document.body.querySelectorAll("*")) {
      const paint = opaquePaint(element);
      const colour = paint && paint !== "media" ? channels(paint) : undefined;
      if (!colour || Math.max(colour[0]!, colour[1]!, colour[2]!) > 40) continue;
      const box = element.getBoundingClientRect();
      const shown = intersect(rectOf(box), { x: 0, y: 0, width: stage.width, height: stage.height });
      if (!shown || shown.width < 8 || shown.height < 8) continue;
      const area = shown.width * shown.height;
      if (area < stageArea * 0.001 || area > stageArea * 0.5) continue;
      if (shown.width >= stage.width * 0.95 || shown.height >= stage.height * 0.95) continue;
      // A pill or a disc (a phone's island, a dot) is a drawn part; the stray block is a box left behind.
      const radius = parseFloat(infoOf(element).style.borderTopLeftRadius) || 0;
      if (radius >= Math.min(box.width, box.height) * 0.25) continue;
      if ((element.textContent ?? "").trim() || element.querySelector("img, video, canvas, svg")) continue;
      // A dark lane or chart panel holding coloured bars or dots is a container, not a stray block.
      if (
        [...element.querySelectorAll("*")].some((child) => {
          const style = infoOf(child);
          if (style.opacity <= 0.1 || style.style.visibility !== "visible") return false;
          const fill = channels(style.style.backgroundColor);
          const border = parseFloat(style.style.borderTopWidth) + parseFloat(style.style.borderLeftWidth);
          return (
            (fill?.[3] ?? 0) > 0.1 ||
            style.style.backgroundImage !== "none" ||
            (border > 0 && (channels(style.style.borderTopColor)?.[3] ?? 0) > 0.1)
          );
        })
      )
        continue;
      let covered = false;
      let behind: string | undefined;
      for (const fx of [0.2, 0.5, 0.8])
        for (const fy of [0.2, 0.5, 0.8]) {
          const x = shown.x + shown.width * fx;
          const y = shown.y + shown.height * fy;
          const stack = document.elementsFromPoint(x, y);
          const at = stack.indexOf(element);
          if (at < 0) continue;
          // Anything drawn over it, text or a picture or a fill, makes it a backdrop.
          if (
            stack
              .slice(0, at)
              .some(
                (above) =>
                  !element.contains(above) &&
                  infoOf(above).opacity > 0.1 &&
                  ((above.textContent ?? "").trim() !== "" ||
                    MEDIA.has(above.tagName) ||
                    (channels(infoOf(above).style.backgroundColor)?.[3] ?? 0) > 0.1),
              )
          )
            covered = true;
          if (fx === 0.5 && fy === 0.5)
            for (const under of stack.slice(at + 1)) {
              const paintUnder = opaquePaint(under);
              if (paintUnder) {
                behind = paintUnder;
                break;
              }
            }
        }
      // Only a block that stands out from what is behind it can be seen.
      const ground = behind && behind !== "media" ? channels(behind) : undefined;
      if (!behind) continue;
      if (ground && Math.max(...[0, 1, 2].map((channel) => Math.abs(ground[channel]! - colour[channel]!))) < 24)
        continue;
      darkBlocks.push({
        label: labelOf(element),
        names: namesOf(element),
        rect: shown,
        colour: paint!,
        empty: !covered,
      });
    }
  } finally {
    pointerStyle.remove();
  }
  return {
    texts,
    customFamilies: [...new Set([...document.fonts].map((face) => face.family.replace(/^["']|["']$/g, "")))],
    gradients,
    backdrops,
    occlusions,
    darkBlocks,
  };
}

/** tsx's keepNames wraps inner functions in `__name`, which the page does not have. */
export const measureScript = (stage: { width: number; height: number }) =>
  `(() => { const __name = (value) => value; return (${measureVisibleText.toString()})(${JSON.stringify(stage)}); })()`;
