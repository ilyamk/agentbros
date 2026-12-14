/**
 * Project canvas (RFC 0004 §5.1, §5.3): Waiting (pinned) → step rail → panels from the registry → collapsed done steps.
 * Also the project's History and Timeline pages.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { ProjectView, StepRow } from "@contract";
import { FolderX, Terminal } from "lucide-react";
import { useI18n } from "@/i18n";
import { useConsole, useConsoleStore } from "@/store/context";
import { commandLine, formatDuration } from "@/lib/format";
import { AgentsPanel } from "@/panels/generic/agents";
import { ActivityPanel } from "@/panels/generic/activity";
import { MoneyPanel } from "@/panels/generic/money";
import { MediaSlot } from "@/media";
import { Catalogue } from "./catalogue";
import { useRoute, projectHref, type ProjectPageName } from "@/lib/router";
import { cn } from "@/lib/utils";
import { DecisionCard } from "@/components/decision-card";
import { EmptyState } from "@/components/empty-state";
import { StepRail } from "@/components/step-rail";
import { StepStatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { onPanelsChanged, panelsFor, registeredPanels } from "@/panels/registry";
import { HistoryPanel } from "@/panels/generic/history";
import { TimelineView } from "@/views/timeline";
import { CampaignView } from "@/views/campaign";
import { MediaView } from "@/views/media/media-view";
import { PanelSection } from "./panel-section";
import { SnapshotBanner } from "./snapshot-banner";
import { snapshotMode } from "@/lib/snapshot-mode";
import { EditingBanner } from "./editing-table";
import { ProjectHeader } from "./header";

function usePanelRegistry() {
  return useSyncExternalStore(onPanelsChanged, () => registeredPanels().length);
}

export function ProjectPage({
  project,
  view: page,
  decision,
}: {
  project: string;
  view: ProjectPageName;
  /** A notification's click (`#/projects/<id>/decision/<id>`): focus that card once the view is there. */
  decision?: string;
}) {
  const { d } = useI18n();
  const store = useConsoleStore();
  const resource = useConsole((s) => s.views[project]);
  const loaded = !!resource?.data;
  const disconnected = useConsole((s) => s.stream === "offline" || s.stream === "closed");
  const stale = disconnected || resource?.status === "error";
  const [revision, setRevision] = useState<number | null>();

  useEffect(() => {
    store.watch(project);
  }, [store, project]);

  useEffect(() => {
    if (!loaded || !decision || page !== "canvas") return;
    const cards = [...document.querySelectorAll<HTMLElement>('[data-card="decision"]')];
    const card = cards.find((element) => element.dataset.decision === decision);
    card?.scrollIntoView?.({ block: "center" });
    card?.focus({ preventScroll: true });
  }, [loaded, decision, page]);

  if (!resource?.data) {
    if (resource?.status === "error") {
      const notFound = resource.error?.status === 404 || resource.error?.code === "PROJECT_NOT_FOUND";
      return (
        <main id="main" tabIndex={-1} className="outline-none p-4 lg:p-6">
          <EmptyState
            icon={<FolderX />}
            title={notFound ? d.canvas.notFound : d.canvas.loadFailed}
            description={notFound ? d.canvas.notFoundHint : resource.error?.message}
            action={
              notFound ? undefined : (
                <Button variant="outline" onClick={() => void store.loadView(project)}>
                  {d.app.retry}
                </Button>
              )
            }
          />
        </main>
      );
    }
    return (
      <main id="main" tabIndex={-1} aria-busy="true" className="outline-none flex flex-col gap-4 p-4 lg:p-6">
        <span className="sr-only">{d.app.loading}</span>
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </main>
    );
  }

  const view = resource.data;
  const snapshot = snapshotMode();
  return (
    <div className="flex min-w-0 flex-col">
      <ProjectHeader view={view} page={page} />
      {snapshot ? <SnapshotBanner project={view.project.title ?? view.project.id} takenAt={snapshot.takenAt} /> : null}
      <main id="main" tabIndex={-1} className="outline-none flex min-w-0 flex-col gap-5 p-4 lg:p-6">
        {stale ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-waiting p-3 text-sm"
          >
            {d.studio.stale}
            <Button variant="outline" onClick={() => void store.loadView(project)}>
              {d.app.retry}
            </Button>
          </div>
        ) : null}
        {page === "canvas" && decision && !view.waiting.some((d) => d.id === decision) ? (
          (view.waitingTotal ?? 0) > view.waiting.length ? (
            <Catalogue scope="attention" target={decision} project={project} revision={view.revision} />
          ) : (
            <p role="status" className="text-status-waiting">
              {d.studio.expired}
            </p>
          )
        ) : null}
        {snapshot ? (
          <Canvas view={view} />
        ) : page === "team" ? (
          <>
            <AgentsPanel view={view} />
            <ActivityPanel view={view} />
          </>
        ) : page === "budget" ? (
          <>
            <MoneyPanel view={view} />
            {(view.money.totalJobs ?? 0) > view.money.jobs.length ? (
              <Catalogue scope="operations" project={project} revision={view.revision} />
            ) : null}
          </>
        ) : page === "history" ? (
          <section aria-label={d.history.title} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{d.history.title}</h2>
            <HistoryPanel view={view} />
          </section>
        ) : page === "media" ? (
          <MediaView view={view} />
        ) : page === "timeline" ? (
          <>
            <EditingBanner view={view} revision={revision} />
            {view.project.route === "campaign" ? (
              <CampaignView project={project} />
            ) : (
              <TimelineView project={project} onRevision={setRevision} />
            )}
          </>
        ) : (
          <Canvas view={view} />
        )}
      </main>
    </div>
  );
}

export function Canvas({ view }: { view: ProjectView }) {
  const { d, f, p, locale } = useI18n();
  const registryVersion = usePanelRegistry();
  const current = view.current?.step;
  const route = useRoute();
  const target = route.name === "project" ? route.step : undefined;
  const [manual, setSelected] = useState<string>();
  const selected = manual ?? target;
  useEffect(() => {
    setSelected(undefined);
    if (target) document.getElementById("studio-step")?.scrollIntoView?.({ block: "center" });
  }, [target]);
  const selectedStep = view.steps.find((step) => step.id === (selected ?? current));
  const stale = useConsole((s) => s.views[view.project.id]?.status === "error");
  const panels = useMemo(() => panelsFor(view), [view, registryVersion]);
  const preview = view.media.latestRender ?? view.media.animatic;
  const context =
    preview && view.waiting.length === 1 && !view.waiting[0]?.media?.length && view.waiting[0]?.kind === "quote"
      ? preview
      : undefined;
  const done = view.steps.filter((step) => step.status === "done" || step.status === "skipped");

  return (
    <>
      {view.manualReview ? (
        <div id="waiting-heading" tabIndex={-1} className="rounded-xl border border-status-waiting/50 bg-card p-4">
          <strong className="text-status-waiting">{d.studio.manual}</strong>
          <p className="mt-2 text-sm">{view.current?.next.why}</p>
          <code className="mt-2 block break-all text-sm">{view.current?.next.argv.join(" ")}</code>
        </div>
      ) : null}
      {view.waiting.length ? (
        <section aria-labelledby="decisions-heading" className="flex flex-col gap-3">
          <h2
            id="decisions-heading"
            className="flex items-center gap-2 text-sm font-semibold tracking-wide text-status-waiting uppercase"
          >
            <span className="text-foreground">
              {d.canvas.waiting} ({view.waitingTotal ?? view.waiting.length})
            </span>
          </h2>
          {!snapshotMode() && (view.waitingTotal ?? 0) > view.waiting.length ? (
            <a className="text-link" href="#/attention">
              {d.studio.all}
            </a>
          ) : null}
          {/* A static snapshot shows the cards without their actions (WP15, D18). */}
          <div
            className={
              context ? "grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(24rem,1fr)]" : "min-w-0"
            }
          >
            {context ? (
              <div className="min-w-0 overflow-hidden rounded-xl border bg-card p-4">
                <h3 className="mb-3 font-semibold">{d.studio.preview}</h3>
                <MediaSlot
                  project={view.project.id}
                  media={context}
                  variant="thumb"
                  className="[&>button]:max-h-[55vh]"
                />
                <a
                  href={projectHref(view.project.id, "media")}
                  className="mt-3 inline-block text-sm font-medium text-link"
                >
                  {d.studio.materials} →
                </a>
              </div>
            ) : null}
            <fieldset disabled={!!snapshotMode() || stale} className="m-0 grid min-w-0 gap-3 border-0 p-0">
              {view.waiting.map((decision) => (
                <DecisionCard key={decision.id} decision={decision} className="studio-review" />
              ))}
            </fieldset>
          </div>
        </section>
      ) : null}

      {view.steps.length ? (
        <section aria-labelledby="steps-heading" className="flex flex-col gap-3">
          <h2 id="steps-heading" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            {d.canvas.steps}
          </h2>
          <StepRail view={view} selected={selected ?? current} onSelect={setSelected} label={d.canvas.steps} />
          {selected && selected !== current && current ? (
            <a className="text-sm text-link" href={projectHref(view.project.id)} onClick={() => setSelected(undefined)}>
              {d.studio.follow}
            </a>
          ) : null}
          {selectedStep ? <StepDetails step={selectedStep} view={view} /> : null}
        </section>
      ) : null}

      <section aria-label={d.canvas.panels} className="flex flex-col gap-3">
        {panels.map(({ def, collapsed }) => (
          <PanelSection
            key={def.id}
            id={def.id}
            title={def.title?.(d, view) ?? def.id}
            summary={def.summary?.(d, view, locale)}
            defaultOpen={!collapsed}
          >
            <def.component view={view} />
          </PanelSection>
        ))}
      </section>

      {done.length ? (
        <PanelSection id="done-steps" title={p(d.canvas.doneSteps, done.length)} defaultOpen={false}>
          <ul className="flex flex-col divide-y">
            {done.map((step) => (
              <li key={step.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <StepStatusBadge status={step.status} />
                <span className="font-medium">{step.title}</span>
                {step.owner ? (
                  <span className="text-muted-foreground">{f(d.canvas.owner, { owner: step.owner })}</span>
                ) : null}
                {step.durationMs !== undefined ? (
                  <span className="text-muted-foreground">
                    {f(d.canvas.duration, { time: formatDuration(step.durationMs, d.units) })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </PanelSection>
      ) : null}
    </>
  );
}

function StepDetails({ step, view }: { step: StepRow; view: ProjectView }) {
  const { d, f } = useI18n();
  const isCurrent = step.id === view.current?.step;
  return (
    <div
      id="studio-step"
      aria-label={d.canvas.stepDetails}
      role="region"
      className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{step.title}</h3>
        <StepStatusBadge status={step.status} current={isCurrent} />
        {isCurrent ? <span className="text-xs text-muted-foreground">{d.canvas.current}</span> : null}
        {step.gate ? <span className="text-xs text-muted-foreground">· {d.canvas.gate}</span> : null}
        {step.skippable ? <span className="text-xs text-muted-foreground">· {d.canvas.skippable}</span> : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        {step.owner ? <span>{f(d.canvas.owner, { owner: step.owner })}</span> : null}
        {step.durationMs !== undefined ? (
          <span>{f(d.canvas.duration, { time: formatDuration(step.durationMs, d.units) })}</span>
        ) : null}
        {step.critic ? (
          <span>
            {step.critic.score !== undefined
              ? f(d.canvas.criticScore, { round: step.critic.round, score: step.critic.score })
              : f(d.canvas.critic, { round: step.critic.round })}
          </span>
        ) : null}
      </div>
      {step.reasons.length ? (
        <div>
          <p className="text-xs font-medium text-muted-foreground">{d.canvas.reasons}</p>
          <ul className="list-disc ps-5">
            {step.reasons.map((reason, index) => (
              <li key={index} className="break-words">
                {reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {isCurrent && view.current ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">{d.canvas.next}</p>
          {view.current.next.argv.length ? (
            <pre
              tabIndex={0}
              className="flex gap-2 overflow-x-auto focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none rounded-md bg-muted px-3 py-2 font-mono text-xs"
            >
              <Terminal className="size-4 shrink-0" aria-hidden="true" />
              <code>{commandLine(view.current.next.argv)}</code>
            </pre>
          ) : null}
          {view.current.next.why ? <p className="break-words">{view.current.next.why}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
