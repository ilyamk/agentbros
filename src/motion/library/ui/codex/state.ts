import { countPieces } from "./text";
import type { CodexAppConfig, CodexBlock, CodexItem } from "./schema";

/** A thread item as drawn at one frame: `age` frames since it appeared, `words` revealed so far (null = all). */
export type LiveItem = CodexItem & { age: number; words: number | null; showMeta: boolean };

type Chat = { title: string; status: "idle" | "running" | "link" | "unread"; age: number };
type Project = { name: string; open: boolean; chats: Chat[] };

export type CodexState = {
  mode: "empty" | "thread";
  title: string;
  items: LiveItem[];
  composerText: string;
  typing: boolean;
  focused: boolean;
  running: boolean;
  selected: string | null;
  pinned: Chat[];
  projects: Project[];
  press: { target: string; age: number } | null;
  /** The chat this thread belongs to: `finish` stops only its spinner. */
  active: string | null;
  frame: number;
};

const countWords = (blocks: CodexBlock[]) =>
  blocks.reduce((n, b) => {
    const texts = b.type === "paragraph" ? [b.text] : b.items;
    return n + texts.reduce((m, t) => m + countPieces(t), 0);
  }, 0);

/** Applies `script` events up to `frame` on top of the static props. Pure: same props and frame, same state. */
export const resolveCodexState = (p: CodexAppConfig, frame: number): CodexState => {
  const st: CodexState = {
    mode: p.mode,
    title: p.title,
    items: p.items.map((it) => ({ ...it, age: 1e6, words: null, showMeta: true })),
    composerText: p.composerText,
    typing: false,
    focused: p.composerText.length > 0,
    running: p.running,
    selected: p.selected,
    pinned: p.pinned.map((c) => ({ ...c, age: 1e6 })),
    projects: p.projects.map((pr) => ({ ...pr, chats: pr.chats.map((c) => ({ ...c, age: 1e6 })) })),
    press: null,
    active: p.selected,
    frame,
  };
  const events = p.script
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.at - b.e.at || a.i - b.i)
    .map((x) => x.e);
  const allChats = () => [...st.pinned, ...st.projects.flatMap((pr) => pr.chats)];
  for (const ev of events) {
    if (ev.at > frame) break;
    const age = frame - ev.at;
    switch (ev.type) {
      case "type": {
        const n = Math.min(ev.text.length, Math.floor(age * ev.charsPerFrame) + 1);
        st.composerText = ev.text.slice(0, n);
        st.typing = n < ev.text.length;
        st.focused = true;
        break;
      }
      case "send": {
        const text = st.composerText;
        if (st.mode === "empty") {
          st.mode = "thread";
          st.items = [];
          st.title = ev.title ?? text.split(/\s+/).slice(0, 6).join(" ");
        }
        st.items.push({ kind: "user", text, age, words: null, showMeta: false });
        st.composerText = "";
        st.typing = false;
        st.running = true;
        st.press = { target: "send", age };
        break;
      }
      case "think":
        if (age < ev.frames) st.items.push({ kind: "thinking", label: ev.label, age, words: null, showMeta: false });
        break;
      case "stream": {
        const total = countWords(ev.blocks);
        const n = Math.min(total, Math.floor(age * ev.wordsPerFrame) + 1);
        st.items.push({
          kind: "assistant",
          blocks: ev.blocks,
          meta: ev.meta,
          age,
          words: n >= total ? null : n,
          showMeta: false,
        });
        break;
      }
      case "tool":
        st.items.push({ kind: "tool", text: ev.text, icon: ev.icon, age, words: null, showMeta: false });
        break;
      case "finish":
        st.running = false;
        st.items = st.items.filter((it) => it.kind !== "thinking");
        for (let i = st.items.length - 1; i >= 0; i--) {
          const it = st.items[i];
          if (it.kind === "assistant") {
            it.showMeta = true;
            break;
          }
        }
        for (const c of allChats()) if (c.title === st.active && c.status === "running") c.status = "idle";
        break;
      case "select":
        st.selected = ev.target;
        st.active = ev.target;
        st.press = { target: ev.target === "newChat" ? "newChat" : `sidebar.${ev.target}`, age };
        if (ev.target === "newChat") {
          st.mode = "empty";
          st.items = [];
          st.title = "";
          st.running = false;
          st.focused = true;
        }
        break;
      case "addChat": {
        const chat: Chat = { title: ev.title, status: ev.status, age };
        const pr = ev.project ? st.projects.find((x) => x.name === ev.project) : null;
        if (pr) {
          pr.open = true;
          pr.chats.unshift(chat);
        } else st.pinned.unshift(chat);
        if (ev.select) st.selected = ev.title;
        st.active = ev.title;
        break;
      }
      case "status":
        for (const c of allChats()) if (c.title === ev.chat) c.status = ev.status;
        break;
      case "press":
        st.press = { target: ev.target, age };
        break;
    }
  }
  if (st.mode === "thread" && st.selected === "newChat") st.selected = null;
  return st;
};
