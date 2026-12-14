/** Home (RFC 0004 §5.1, US1): project cards, the global "Waiting for you", recent deliveries and month spend. */
import { useEffect } from "react";
import type { ProjectSummary } from "@contract";
import { Bot, CalendarClock, Clapperboard, FolderOpen, Inbox, PackageCheck } from "lucide-react";
import { useI18n } from "@/i18n";
import { useConsole, useConsoleStore } from "@/store/context";
import { useNow } from "@/lib/clock";
import { formatRelative, formatUsd } from "@/lib/format";
import { projectHref } from "@/lib/router";
import { CONTROL_TONE } from "@/lib/status";
import { DecisionCard } from "@/components/decision-card";
import { EmptyState } from "@/components/empty-state";
import { RetryImg } from "@/media/retry-img";
import { frameSrc } from "@/media/thumbs";
import { StepStatusBadge, ToneBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { MediaSlot } from "@/media";
import { spendText } from "@/panels/generic/money";
import { ProjectSettings } from "./project-settings";

export function HomePage({ projectsOnly = false }: { projectsOnly?: boolean }) {
  const { d, f, locale } = useI18n();
  const store = useConsoleStore();
  const home = useConsole((s) => s.home);
  const now = useNow();

  useEffect(() => {
    store.watch(undefined);
  }, [store]);

  const data = home.data;
  const showSettings = !!(store.client.renameProject && store.client.removeProject);
  const waiting = data?.projects.reduce((n, p) => n + p.waiting, 0) ?? 0;
  const manual = data?.projects.filter((p) => p.manualReview) ?? [];
  const titles = new Map(data?.projects.map((project) => [project.id, project.title ?? project.id]));
  return (
    <main id="main" tabIndex={-1} className="outline-none flex min-w-0 flex-col gap-6 p-4 lg:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-bold tracking-tight">
          {projectsOnly ? d.home.projects : d.studio.title}
        </h1>
      </header>

      {!data ? (
        home.status === "error" ? (
          <EmptyState
            title={home.error?.code === "UNAUTHORIZED" ? d.errors.unauthorized : d.errors.network}
            description={home.error?.message}
            action={
              <Button variant="outline" onClick={() => void store.loadHome()}>
                {d.app.retry}
              </Button>
            }
          />
        ) : (
          <div aria-busy="true" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <span className="sr-only">{d.app.loading}</span>
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
          </div>
        )
      ) : (
        <>
          {home.status === "error" ? (
            <p role="alert" className="text-status-waiting">
              {d.studio.stale}{" "}
              <Button variant="outline" onClick={() => void store.loadHome()}>
                {d.app.retry}
              </Button>
            </p>
          ) : null}
          {!projectsOnly ? (
            <>
              <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card sm:grid-cols-4">
                {[
                  [
                    d.studio.current,
                    data.projects.filter((p) => p.control === "running" && (p.step || p.activeAgent || p.waiting))
                      .length,
                  ],
                  [d.home.waiting, waiting],
                  [d.home.monthSpend, data.monthSpentUsd === undefined ? "—" : formatUsd(data.monthSpentUsd, locale)],
                  [
                    d.money.reserved,
                    formatUsd(
                      data.projects.reduce((sum, p) => sum + (p.reservedUsd ?? 0), 0),
                      locale,
                    ),
                  ],
                ].map(([label, value], i) => (
                  <div className="min-w-0 border-e p-4 last:border-0" key={label}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd
                      className={
                        "mt-1 text-xl font-bold tabular-nums lg:text-2xl " +
                        (i === 1 ? "text-status-waiting" : i === 3 ? "text-primary" : "")
                      }
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {data.monthEstimatedUsd || data.monthUnknownPriced || data.unreadableProjects?.length ? (
                <p className="flex flex-wrap gap-4 text-sm text-status-waiting">
                  {data.monthEstimatedUsd ? (
                    <span>
                      {d.studio.estimates} · {formatUsd(data.monthEstimatedUsd, locale)}
                    </span>
                  ) : null}
                  {data.monthUnknownPriced ? (
                    <span>
                      {d.money.unknownPriced} · {data.monthUnknownPriced}
                    </span>
                  ) : null}
                  {data.unreadableProjects?.length ? (
                    <span>
                      {d.studio.partial} {data.unreadableProjects.join(", ")}
                    </span>
                  ) : null}
                  {data.timeZone}
                </p>
              ) : null}
              <section aria-labelledby="home-waiting" className="flex flex-col gap-3">
                <h2 id="home-waiting" className="flex items-center gap-2 text-lg font-semibold">
                  <Inbox className="size-5 text-status-waiting" aria-hidden="true" />
                  {d.home.waiting}
                  {waiting ? <span className="text-muted-foreground">({waiting})</span> : null}
                  <a href="#/attention" className="ms-auto text-sm font-medium text-link">
                    {d.studio.all} →
                  </a>
                </h2>
                {data.waiting.length || manual.length ? (
                  <div className="divide-y rounded-xl border bg-card">
                    {manual.slice(0, 4).map((p) => (
                      <a
                        key={p.id}
                        className="block p-4 font-medium hover:bg-muted"
                        href={projectHref(p.id) + "/step/" + encodeURIComponent(p.step ?? "delivery")}
                      >
                        <span className="text-status-waiting">{d.studio.manual}</span> · {p.title ?? p.id} ·{" "}
                        {p.stepTitle}
                      </a>
                    ))}
                    {data.waiting.slice(0, 4).map((decision) => (
                      <details key={decision.project + ":" + decision.id} className="group p-4">
                        <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                          <span className="flex min-w-0 flex-col items-start gap-1">
                            <ToneBadge tone="waiting">{d.decision.kinds[decision.kind]}</ToneBadge>
                            <span className="font-semibold break-words">
                              {titles.get(decision.project) ?? decision.project} · {decision.title}
                            </span>
                            <span className="text-sm text-muted-foreground">
                              {decision.step} · {formatRelative(decision.createdAt, now, locale)}
                            </span>
                          </span>
                          <span className="rounded-lg border px-3 py-2 text-sm font-medium group-open:text-link">
                            {d.studio.details}
                          </span>
                        </summary>
                        <fieldset className="mt-3 min-w-0" disabled={home.status === "error"}>
                          <DecisionCard decision={decision} className="studio-review" />
                        </fieldset>
                      </details>
                    ))}
                  </div>
                ) : (
                  <EmptyState compact icon={<Inbox />} title={d.home.noWaiting} description={d.home.noWaitingHint} />
                )}
              </section>
            </>
          ) : null}
          <section aria-labelledby="home-projects" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="home-projects" className="flex items-center gap-2 text-lg font-semibold">
                <FolderOpen className="size-5 text-muted-foreground" aria-hidden="true" />
                {d.home.projects}
              </h2>
              {!projectsOnly ? (
                <a className="text-sm font-medium text-link" href="#/projects">
                  {d.home.projects} →
                </a>
              ) : null}
            </div>
            {data.projects.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {data.projects.map((project) => (
                  <li key={project.id} className="relative min-w-0">
                    <ProjectCard project={project} now={now} showSettings={showSettings} />
                    {showSettings ? <ProjectSettings project={project.id} title={project.title ?? project.id} /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<Clapperboard />} title={d.home.noProjects} description={d.home.noProjectsHint} />
            )}
          </section>

          {!projectsOnly ? (
            <section aria-labelledby="home-deliveries" className="flex flex-col gap-3">
              <h2 id="home-deliveries" className="flex items-center gap-2 text-lg font-semibold">
                <PackageCheck className="size-5 text-muted-foreground" aria-hidden="true" />
                {d.home.deliveries}
              </h2>
              {data.recentDeliveries?.length ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
                  {data.recentDeliveries.map((delivery) => (
                    <li key={`${delivery.project}:${delivery.media.path}`} className="flex flex-col gap-1">
                      <MediaSlot project={delivery.project} media={delivery.media} variant="thumb" />
                      <a
                        href={projectHref(delivery.project)}
                        className="text-xs text-link underline-offset-2 hover:underline"
                      >
                        {titles.get(delivery.project) ?? delivery.project}
                      </a>
                      <span className="text-xs text-muted-foreground">
                        {f(d.home.checked, { time: formatRelative(delivery.checkedAt, now, locale) })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState compact title={d.home.noDeliveries} />
              )}
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

function ProjectCard({ project, now, showSettings }: { project: ProjectSummary; now: number; showSettings: boolean }) {
  const { d, f, p, locale } = useI18n();
  const title = project.title ?? project.id;
  // Reserved money counts against the ceiling as the budget meter does: a reservation is never shown as free.
  const share =
    project.ceilingUsd === 0
      ? (project.settledUsd ?? project.spentUsd) + (project.reservedUsd ?? 0) > 0
        ? 100
        : 0
      : project.ceilingUsd
        ? Math.min(
            100,
            (((project.settledUsd ?? project.spentUsd) + (project.reservedUsd ?? 0)) / project.ceilingUsd) * 100,
          )
        : undefined;
  return (
    <a
      href={projectHref(project.id)}
      className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xs transition-colors duration-150 hover:border-ring/60 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className="relative -mx-4 -mt-4 flex aspect-video items-center justify-center overflow-hidden rounded-t-xl bg-muted"
      >
        <Clapperboard className="size-10 text-muted-foreground" />
        {project.latestRender ? (
          <RetryImg
            src={frameSrc(project.id, project.latestRender, 0, 320)}
            className="absolute inset-0 size-full object-cover"
            fallback={null}
          />
        ) : null}
        <span className="absolute top-3 start-3 rounded-md bg-background/95 px-2 py-1 text-xs font-medium">
          {project.playbook ?? project.route}
        </span>
      </span>
      <div className={`flex items-start justify-between gap-2 ${showSettings ? "pe-9" : ""}`}>
        <div className="min-w-0">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {[project.route, project.filmType, project.playbook].filter(Boolean).join(" · ")}
          </p>
        </div>
        {project.waiting ? <ToneBadge tone="waiting">{p(d.home.waitingCount, project.waiting)}</ToneBadge> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {project.stepTitle || project.step ? <span>{project.stepTitle ?? project.step}</span> : null}
        {project.stepStatus ? <StepStatusBadge status={project.stepStatus} current /> : null}
        {project.control !== "running" ? (
          <ToneBadge tone={CONTROL_TONE[project.control]}>{d.control[project.control]}</ToneBadge>
        ) : null}
      </div>
      {project.activeAgent ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Bot className="size-3.5" aria-hidden="true" />
          <span className="text-foreground">{project.activeAgent.name}</span>·{" "}
          {formatRelative(project.activeAgent.since, now, locale)}
        </p>
      ) : null}
      <div className="mt-auto flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="tabular-nums">{spendText({ d, f, locale }, project)}</span>
          <span className="flex items-center gap-1">
            <CalendarClock className="size-3.5" aria-hidden="true" />
            {f(d.home.updated, { time: formatRelative(project.updatedAt, now, locale) })}
          </span>
        </div>
        {share !== undefined ? <Progress value={share} aria-label={d.money.budget} /> : null}
      </div>
    </a>
  );
}
