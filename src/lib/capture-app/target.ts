import { z } from "zod";

/**
 * Where an action lands, by the most stable handle the product offers: a `data-tour` id, a `data-testid`, an ARIA role
 * and accessible name, or a CSS selector last. `nth` picks one of several matches (0-based); without it a second match
 * is an error, so a moved or duplicated control is caught instead of clicked at random.
 */
export const captureTargetSchema = z.union([
  z.object({ tour: z.string().min(1), nth: z.number().int().min(0).optional() }).strict(),
  z.object({ testId: z.string().min(1), nth: z.number().int().min(0).optional() }).strict(),
  z
    .object({
      role: z.string().min(1),
      name: z.string().min(1),
      /** Match the whole accessible name (default) or a substring of it, both case- and space-insensitive. */
      exact: z.boolean().optional(),
      nth: z.number().int().min(0).optional(),
    })
    .strict(),
  z.object({ css: z.string().min(1), nth: z.number().int().min(0).optional() }).strict(),
  /**
   * Visible words on the page, matched inside one text node (case-sensitive, spaces as written); the box is the
   * words' own rectangle, not their element's, so a marker covers exactly them. `closest` gives the box of their
   * nearest ancestor matching that CSS selector instead: the row, card or chip the words name.
   */
  z
    .object({
      text: z.string().min(1),
      closest: z.string().min(1).optional(),
      nth: z.number().int().min(0).optional(),
    })
    .strict(),
]);

export type CaptureTarget = z.infer<typeof captureTargetSchema>;

/** A point inside the target's box, as fractions of its width and height; [0.5, 0.5] is the centre. */
export const boxPointSchema = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
export type BoxPoint = z.infer<typeof boxPointSchema>;

/** CSS-pixel box in the viewport: [x, y, width, height]. */
export type Box = [number, number, number, number];

export const describeTarget = (target: CaptureTarget): string => {
  const nth = target.nth === undefined ? "" : ` #${target.nth}`;
  if ("tour" in target) return `tour "${target.tour}"${nth}`;
  if ("testId" in target) return `testId "${target.testId}"${nth}`;
  if ("role" in target) return `${target.role} "${target.name}"${nth}`;
  if ("text" in target) return `text "${target.text}"${target.closest ? ` in ${target.closest}` : ""}${nth}`;
  return `css ${target.css}${nth}`;
};

export const pointInBox = (box: Box, point: BoxPoint = [0.5, 0.5]) => ({
  x: box[0] + box[2] * point[0],
  y: box[1] + box[3] * point[1],
});

/**
 * Page-side resolver, injected once per document. `window.__captureFind(target)` returns `{ count, box, cursor }` for
 * the chosen visible match (or `{ count: 0 }`); `window.__captureBoxes(targets)` returns one box or null per entry.
 * Role and name follow the common cases of the accessibility tree (explicit `role`, implicit roles of native elements,
 * name from aria-labelledby, aria-label, a field's <label>, alt, a control's own words, title, then text), not the full accname algorithm.
 */
export const targetResolverSource = String.raw`(() => {
  if (window.__captureFind) return;
  const implicit = {
    button: 'button, input[type="button"], input[type="submit"], input[type="reset"], summary',
    link: 'a[href], area[href]',
    textbox: 'input:not([type]), input[type="text"], input[type="email"], input[type="search"], input[type="url"], input[type="tel"], input[type="password"], textarea',
    searchbox: 'input[type="search"]',
    checkbox: 'input[type="checkbox"]',
    radio: 'input[type="radio"]',
    combobox: 'select',
    heading: 'h1, h2, h3, h4, h5, h6',
    img: 'img[alt]',
    dialog: 'dialog',
    navigation: 'nav',
    list: 'ul, ol',
    listitem: 'li',
    tab: '',
    menuitem: '',
    option: 'option',
  };
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  // The words of a field's own <label>, without the field itself (a select would add all its options).
  const labelText = (el) =>
    el.matches('input, select, textarea')
      ? [...(el.labels || [])]
          .map((label) => {
            const copy = label.cloneNode(true);
            for (const field of copy.querySelectorAll('input, select, textarea')) field.remove();
            return copy.textContent || '';
          })
          .join(' ')
          .trim()
      : '';
  const namedByWords = 'button, summary, a[href], option, ' + ['button', 'link', 'tab', 'menuitem', 'option', 'radio', 'checkbox', 'switch'].map((role) => '[role="' + role + '"]').join(', ');
  const name = (el) => {
    const by = el.getAttribute('aria-labelledby');
    if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ');
    // A button or link is named by its words; its title is a tooltip, which counts only when it has none (a bare × is no word).
    const text = (el.textContent || '').trim();
    const words = el.matches(namedByWords) && /[\p{L}\p{N}]/u.test(text) && text;
    return el.getAttribute('aria-label') || labelText(el) || el.getAttribute('alt') || words || el.getAttribute('title') || el.textContent || el.value || '';
  };
  const candidates = (t) => {
    if (t.tour !== undefined) return [...document.querySelectorAll('[data-tour="' + CSS.escape(t.tour) + '"]')];
    if (t.testId !== undefined) return [...document.querySelectorAll('[data-testid="' + CSS.escape(t.testId) + '"]')];
    if (t.css !== undefined) return [...document.querySelectorAll(t.css)];
    const native = implicit[t.role];
    const selector = '[role="' + CSS.escape(t.role) + '"]' + (native ? ', ' + native : '');
    const want = norm(t.name);
    const matching = (namesOf) => [...document.querySelectorAll(selector)].filter((el) => {
      const explicit = el.getAttribute('role');
      if (explicit && explicit !== t.role) return false;
      return namesOf(el).map(norm).some((got) => (t.exact === false ? got.includes(want) : got === want));
    });
    const named = matching((el) => [name(el)]);
    // Words may carry a count («Close 6») that the title leaves out, so a title, or a field's value, still finds what no name does.
    return named.some(visible) ? named : matching((el) => [el.getAttribute('title') || name(el), el.matches('input') ? el.value : '']);
  };
  const boxOf = (el) => {
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100);
  };
  // Text targets: each visible occurrence inside a text node, as a Range whose rectangle is the words themselves.
  // Typographic hyphens and no-break spaces match their plain forms; one character each, so offsets stay put.
  const plain = (text) => text.replace(/[\u2010\u2011\u2012\u2013]/g, '-').replace(/[\u00a0\u202f\u2007]/g, ' ');
  const textMatches = (wanted) => {
    const want = plain(wanted);
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || !visible(parent)) continue;
      const data = plain(node.data);
      for (let i = data.indexOf(want); i >= 0; i = data.indexOf(want, i + want.length)) {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + want.length);
        const r = range.getBoundingClientRect();
        // Only words on screen: a page may keep copies off it (other panels, a gallery of states).
        const onScreen = r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
        if (r.width > 0 && r.height > 0 && onScreen) out.push({ el: parent, range });
      }
    }
    return out;
  };
  const rangeBox = (range) => {
    const r = range.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 100) / 100);
  };
  const pick = (t) => {
    if (t.text !== undefined) {
      const found = textMatches(t.text);
      const hit = t.nth !== undefined ? found[t.nth] : found.length === 1 ? found[0] : undefined;
      if (hit && t.closest) {
        const el = hit.el.closest(t.closest);
        return { count: el ? found.length : 0, el };
      }
      return { count: found.length, el: hit && hit.el, range: hit && hit.range };
    }
    const found = candidates(t).filter(visible);
    if (t.nth !== undefined) return { count: found.length, el: found[t.nth] };
    return { count: found.length, el: found.length === 1 ? found[0] : undefined };
  };
  // The panel an element sits in (a card, a dialog, a sheet): its nearest ancestor that draws a surface, if that
  // is clearly larger than the element and still a part of the screen. A camera frames it so a close-up never cuts
  // the element's own text mid-word.
  const surface = (el) => {
    const s = getComputedStyle(el);
    const bg = s.backgroundColor;
    return (
      el.tagName === 'DIALOG' || el.getAttribute('role') === 'dialog' ||
      (s.boxShadow && s.boxShadow !== 'none') ||
      ['Top', 'Right', 'Bottom', 'Left'].filter((side) => parseFloat(s['border' + side + 'Width']) > 0).length >= 3 ||
      (bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg))
    );
  };
  const aroundOf = (el) => {
    const r = el.getBoundingClientRect();
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      if (!surface(a)) continue;
      const b = a.getBoundingClientRect();
      if (b.width < r.width + 24 && b.height < r.height + 24) continue;
      if (b.width > innerWidth * 0.9 || b.height > innerHeight * 0.75) return undefined;
      return boxOf(a);
    }
    return undefined;
  };
  window.__captureFind = (t, point) => {
    const { count, el, range } = pick(t);
    if (!el) return { count };
    const box = range ? rangeBox(range) : boxOf(el);
    const around = aroundOf(el);
    const p = point || [0.5, 0.5];
    const x = box[0] + box[2] * p[0];
    const y = box[1] + box[3] * p[1];
    const hit = document.elementFromPoint(x, y) || el;
    return { count, box, around, x, y, cursor: getComputedStyle(hit).cursor };
  };
  // The boxes of the target's text lines, top to bottom: rectangles that overlap vertically are one line.
  window.__captureLines = (t) => {
    const { el, range } = pick(t);
    if (!el) return [];
    let words = range;
    if (!words) {
      words = document.createRange();
      words.selectNodeContents(el);
    }
    const lines = [];
    for (const r of words.getClientRects()) {
      if (r.width <= 0 || r.height <= 0) continue;
      const line = lines.find((l) => Math.min(l.b, r.bottom) - Math.max(l.t, r.top) > 0.5 * Math.min(l.b - l.t, r.height));
      if (line) {
        line.l = Math.min(line.l, r.left);
        line.r = Math.max(line.r, r.right);
        line.t = Math.min(line.t, r.top);
        line.b = Math.max(line.b, r.bottom);
      } else lines.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
    }
    return lines.sort((a, b) => a.t - b.t).map((l) => [l.l, l.t, l.r - l.l, l.b - l.t].map((v) => Math.round(v * 100) / 100));
  };
  window.__captureFocus = (t) => {
    const { el } = pick(t);
    if (el) el.focus();
    return Boolean(el);
  };
  window.__captureScroll = (t, dy) => {
    const { el } = pick(t);
    if (el) el.scrollBy({ top: dy, behavior: 'instant' });
    return Boolean(el);
  };
  window.__captureBoxes = (targets) => targets.map((t) => {
    const { el, range } = pick(t);
    return el ? (range ? rangeBox(range) : boxOf(el)) : null;
  });
})()`;
