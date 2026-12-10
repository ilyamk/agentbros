/**
 * Activity (2026-12-10): what the agent was asked, what it did and what it answered, per chat session and turn, from
 * the project's journal (`lib/activity-feed.ts`). The newest turn is open; older turns fold to their request and reply.
 * The user's and the agent's words are shown as written (replies through `lib/markdown.tsx`). Read-only.
 */
import { useEffect, useMemo, useState } from "react";
import type { ConsoleEvent } from "@contract";
import {
  Bot,
  CircleCheck,
  CircleX,
  Coins,
  MessageSquare,
  MessageSquareText,
  Terminal,
  TriangleAlert,
} from "lucide-react";
import { plural, useI18n } from "@/i18n";
import { buildFeed, type Session, type Step, type Turn } from "@/lib/activity-feed";
import { formatDuration, formatTime } from "@/lib/format";
import { Markdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { useConsole, useConsoleStore } from "@/store/context";
import { EmptyState } from "@/components/empty-state";
import { ToneBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import type { PanelProps } from "../registry";

/** Turns shown per session at first and per "show earlier". */
const TURNS_SHOWN = 5;
/** Steps shown per turn before the earlier ones fold. */
const STEPS_SHOWN = 25;

const EMPTY: readonly ConsoleEvent[] = [];

function StepRow({ step }: { step: Step }) {
  const { d, f, locale } = useI18n();
  let icon = <Terminal />;
  let text = "";
  let detail: string | undefined;
  let failed = false;
  let ok = false;
  switch (step.kind) {
    case "tool": {
      text = step.text;
      detail = step.command && step.command !== step.text ? step.command : undefined;
      if (step.cli) {
        failed = step.cli.ok === false;
        ok = step.cli.ok === true;
        if (failed)
          detail = [detail, f(d.activity.ranFailed, { alias: step.cli.alias, error: step.cli.error ?? "" })]
            .filter(Boolean)
            .join("\n");
      }
      break;
    }
    case "cli":
      failed = step.cli.ok === false;
      ok = step.cli.ok === true;
      text = failed
        ? f(d.activity.ranFailed, { alias: step.cli.alias, error: step.cli.error ?? "" })
        : f(d.activity.ran, { alias: step.cli.alias });
      detail = [step.argv?.join(" "), step.message].filter(Boolean).join("\n") || undefined;
      break;
    case "job":
      icon = <Coins />;
      failed = step.state === "failed" || step.state === "cancelled";
      ok = step.state === "published" || step.state === "validated";
      text = f(d.activity.job, {
        job: step.jobId,
        state: d.generations.state[step.state as keyof typeof d.generations.state] ?? step.state,
      });
      break;
    case "subagent":
      icon = <Bot />;
      text =
        step.phase === "start"
          ? f(d.activity.subagentStarted, { name: step.name })
          : step.phase === "end"
            ? f(d.activity.subagentEnded, { name: step.name })
            : f(d.activity.subagent, { name: step.name });
      detail = step.text;
      break;
    case "note":
      icon = step.failed ? <TriangleAlert /> : <MessageSquare />;
      failed = step.failed;
      text = step.text;
      break;
  }
  const elapsed =
    (step.kind === "tool" || step.kind === "cli") && step.cli?.elapsedMs !== undefined
      ? formatDuration(step.cli.elapsedMs, d.units)
      : undefined;
  return (
    <li data-activity-step={step.kind} className="flex min-w-0 items-start gap-2 text-sm">
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 flex size-5 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-3.5",
          failed && "text-status-blocked",
          ok && "text-status-done",
        )}
      >
        {failed ? <CircleX /> : ok ? <CircleCheck /> : icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="break-words">{text}</span>
        {detail ? (
          <code className="font-mono text-xs break-all whitespace-pre-wrap text-muted-foreground">{detail}</code>
        ) : null}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {[step.kind === "tool" ? step.agent : undefined, elapsed, formatTime(step.at, locale)]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </li>
  );
}

function TurnBody({ turn, open }: { turn: Turn; open: boolean }) {
  const { d, p, locale } = useI18n();
  const hidden = Math.max(0, turn.steps.length - STEPS_SHOWN);
  const steps = turn.steps.slice(hidden);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {turn.request ? (
        <div data-activity-request className="flex min-w-0 flex-col gap-1 rounded-md bg-muted/60 p-2">
          <p className="text-xs font-medium text-muted-foreground">
            {d.activity.request} · {formatTime(turn.request.at, locale)}
          </p>
          <p className="text-sm break-words whitespace-pre-wrap">{turn.request.body ?? turn.request.text}</p>
        </div>
      ) : null}
      {turn.steps.length ? (
        <div className="flex min-w-0 flex-col gap-1">
          {hidden + turn.droppedSteps ? (
            <Disclosure summary={p(d.activity.olderSteps, hidden + turn.droppedSteps)} size="xs" muted>
              <ol className="mt-1 flex flex-col gap-1">
                {turn.steps.slice(0, hidden).map((step) => (
                  <StepRow key={step.id} step={step} />
                ))}
              </ol>
            </Disclosure>
          ) : null}
          <ol aria-label={p(d.activity.steps, turn.steps.length)} className="flex flex-col gap-1">
            {steps.map((step) => (
              <StepRow key={step.id} step={step} />
            ))}
          </ol>
        </div>
      ) : null}
      {turn.reply ? (
        <div data-activity-reply className="flex min-w-0 flex-col gap-1 rounded-md border p-2">
          <p className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <MessageSquareText className="size-3.5" aria-hidden="true" />
            {d.activity.reply} · {formatTime(turn.reply.at, locale)}
          </p>
          <Markdown source={turn.reply.body ?? turn.reply.text} />
        </div>
      ) : open ? (
        <ToneBadge tone="current" className="self-start">
          {d.activity.inProgress}
        </ToneBadge>
      ) : null}
    </div>
  );
}

/** A folded turn's one line: the request, else the reply, else the first step. */
function turnLine(turn: Turn): string {
  const first = turn.steps[0];
  return turn.request?.text ?? turn.reply?.text ?? (first && "text" in first ? (first.text ?? "") : "");
}

function SessionBlock({ session, newest }: { session: Session; newest: boolean }) {
  const { d, f, p, locale } = useI18n();
  const [shown, setShown] = useState(TURNS_SHOWN);
  const turns = [...session.turns].reverse();
  const visible = turns.slice(0, shown);
  const more = turns.length - visible.length + session.droppedTurns;
  const title = session.id ? f(d.activity.session, { id: session.id.slice(0, 8) }) : d.activity.noSession;
  const meta = f(d.activity.sessionMeta, {
    turns: p(d.activity.turns, session.turns.length + session.droppedTurns),
    time: formatTime(session.lastAt, locale, true),
  });
  const body = (
    <div className="mt-2 flex min-w-0 flex-col gap-3">
      {visible.map((turn, index) =>
        index === 0 ? (
          <section key={turn.id} data-activity-turn={turn.id} aria-label={turnLine(turn) || title}>
            <TurnBody turn={turn} open={newest} />
          </section>
        ) : (
          <Disclosure
            key={turn.id}
            data-activity-turn={turn.id}
            variant="card"
            summary={
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatTime(turn.startedAt, locale)}
                </span>
                <span className="truncate font-normal">{turnLine(turn)}</span>
              </span>
            }
          >
            <div className="mt-2">
              <TurnBody turn={turn} open={false} />
            </div>
          </Disclosure>
        ),
      )}
      {more > 0 && visible.length < turns.length ? (
        <Button variant="outline" size="sm" className="self-start" onClick={() => setShown(shown + TURNS_SHOWN * 2)}>
          {p(d.activity.olderTurns, turns.length - visible.length)}
        </Button>
      ) : null}
    </div>
  );
  return (
    <Disclosure
      data-activity-session={session.id ?? "none"}
      variant="card"
      open={newest || undefined}
      summary={
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span>{title}</span>
          <span className="text-xs font-normal text-muted-foreground">{meta}</span>
        </span>
      }
    >
      {body}
    </Disclosure>
  );
}

export function ActivityPanel({ view }: PanelProps) {
  const { d } = useI18n();
  const store = useConsoleStore();
  const project = view.project.id;
  const state = useConsole((s) => s.events[project]);
  useEffect(() => {
    void store.loadEvents(project);
  }, [store, project]);
  const items = state?.items ?? EMPTY;
  const feed = useMemo(() => buildFeed(items), [items]);
  if (!feed.sessions.length)
    return state?.status === "loading" ? (
      <p className="text-sm text-muted-foreground">{d.app.loading}</p>
    ) : (
      <EmptyState compact icon={<MessageSquare />} title={d.activity.empty} description={d.activity.emptyHint} />
    );
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {feed.sessions.map((session, index) => (
        <SessionBlock key={session.id ?? "none"} session={session} newest={index === 0} />
      ))}
      {feed.narrated ? null : <p className="text-xs text-muted-foreground">{d.activity.hooksHint}</p>}
    </div>
  );
}
