/* global LAB_CATALOGUE, REPO_DATA */
"use strict";

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {Element} parent @param {K} tag @param {string} text @param {string} className
 * @returns {HTMLElementTagNameMap[K]}
 */
function append(parent, tag, text = "", className = "") {
  const child = document.createElement(tag);
  if (text) child.textContent = text;
  if (className) child.className = className;
  parent.append(child);
  return child;
}

/** @param {Element} parent @param {string} text @param {string} href @param {string} className */
function link(parent, text, href, className = "") {
  const anchor = append(parent, "a", text, className);
  anchor.href = href;
  return anchor;
}

const counts = document.querySelector(".counts");
const cards = document.querySelector(".cards");
const results = document.querySelector("tbody");
const snapshot = document.querySelector("#snapshot");
if (!counts || !cards || !results || !snapshot) throw new Error("Missing gallery elements");

for (const [label, total] of [
  ["Agent definitions", REPO_DATA.summary.agents],
  ["Film routes", REPO_DATA.summary.routes],
  ["CLI aliases", REPO_DATA.summary.commands],
  ["Motion blocks", REPO_DATA.summary.blocks],
  ["Playbooks", REPO_DATA.summary.playbooks],
  ["Scenes", LAB_CATALOGUE.reduce((number, entry) => number + entry.scenes.length, 0)],
]) {
  const cell = append(counts, "div");
  append(cell, "dt", String(label));
  append(cell, "dd", String(total));
}
snapshot.textContent = `Repository snapshot ${REPO_DATA.snapshot.commit}`;

for (const entry of LAB_CATALOGUE) {
  const card = append(cards, "article", "", "card");
  card.dataset.categories = entry.categories.join(" ");
  if (entry.preview) {
    const preview = link(card, "", entry.url, "visual");
    preview.setAttribute("aria-label", `Open ${entry.title}`);
    const image = append(preview, "img");
    image.src = entry.preview;
    image.alt = "";
    image.loading = "lazy";
  }
  const content = append(card, "div", "", "card-content");
  append(content, "p", entry.libraries.join(" · "), "stack");
  link(append(content, "h3"), entry.title, entry.url);
  append(content, "p", entry.subtitle, "subtitle");
  const scenes = append(content, "ul", "", "scenes");
  for (const scene of entry.scenes) append(scenes, "li", scene.title);
  const actions = append(content, "div", "", "actions");
  link(actions, "Open live ↗", entry.url, "open");
  link(actions, "Source", entry.source);
  link(actions, "Study notes", entry.metadata);

  const row = append(results, "tr");
  link(append(row, "td"), entry.title, entry.url);
  append(row, "td", entry.desktop ? `${entry.desktop.p95Ms} ms` : "—");
  append(row, "td", entry.narrow ? `${entry.narrow.p95Ms} ms` : "—");
  append(row, "td", entry.desktop ? `${entry.desktop.loadedKiB} KiB` : "—");
  append(row, "td", entry.tradeoffs);
}
const measurements = document.querySelector('a[href="results.json"]');
if (measurements instanceof HTMLAnchorElement) measurements.hidden = !LAB_CATALOGUE.some((entry) => entry.desktop);
const filters = Array.from(document.querySelectorAll("button[data-filter]"));
for (const control of filters) {
  control.addEventListener("click", () => {
    const category = control.getAttribute("data-filter");
    for (const filter of filters) filter.setAttribute("aria-pressed", String(filter === control));
    for (const card of cards.querySelectorAll("article")) {
      card.hidden = category !== "all" && !card.dataset.categories?.split(" ").includes(category ?? "");
    }
  });
}
