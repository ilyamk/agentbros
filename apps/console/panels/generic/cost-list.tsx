/**
 * Cost per video (2026-12-10): every paid generation of the project in one compact table, with what it cost in the
 * shared vocabulary of `lib/job-cost.ts` (settled from a receipt; held, quoted, not billed or unknown otherwise), and a
 * total row. A failed attempt keeps its own row ("not billed"); nothing is merged by file name or asset id. Read-only.
 */
import type { Generation } from "@contract";
import { plural, useI18n } from "@/i18n";
import { costText, costTotals, COST_TONE, jobCost } from "@/lib/job-cost";
import { formatUsd } from "@/lib/format";
import { TONE_ICON, TONE_TEXT } from "@/lib/status";
import { cn } from "@/lib/utils";
import { ToneBadge } from "@/components/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { JOB_TONE } from "./money";

/** The video a job made or plans: its result's file name, else the planned path's, else none. */
export function videoName(job: Generation): string | undefined {
  return job.output?.label ?? job.output?.path.split("/").at(-1) ?? job.outputPath?.split("/").at(-1);
}

/** One job's cost with its status icon (colour is never the only signal). */
export function CostBadge({ job, className }: { job: Generation; className?: string }) {
  const i18n = useI18n();
  const cost = jobCost(job);
  const tone = COST_TONE[cost.state];
  const Icon = TONE_ICON[tone];
  return (
    <span data-cost-state={cost.state} className={cn("inline-flex min-w-0 items-start gap-1 tabular-nums", className)}>
      <Icon className={cn("mt-0.5 size-3.5 shrink-0", TONE_TEXT[tone])} aria-hidden="true" />
      <span className="min-w-0 break-words">{costText(i18n, cost)}</span>
    </span>
  );
}

export function CostList({ jobs }: { jobs: readonly Generation[] }) {
  const { d, f, locale } = useI18n();
  if (!jobs.length) return null;
  const totals = costTotals(jobs);
  const usd = (value: number) => formatUsd(value, locale);
  return (
    <section aria-label={d.cost.title} data-cost-list className="flex min-w-0 flex-col gap-2">
      <h3 className="text-sm font-medium">{d.cost.title}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{d.cost.columns.video}</TableHead>
            <TableHead>{d.cost.columns.state}</TableHead>
            <TableHead>{d.cost.columns.cost}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.map((job) => (
            <TableRow key={job.id} data-cost-job={job.id}>
              <TableCell className="max-w-[16rem]">
                <span className="block truncate font-medium" title={job.id}>
                  {videoName(job) ?? d.cost.noFile}
                </span>
                <code className="block truncate font-mono text-xs text-muted-foreground">{job.id}</code>
              </TableCell>
              <TableCell>
                <ToneBadge tone={JOB_TONE[job.state]}>{d.generations.state[job.state]}</ToneBadge>
              </TableCell>
              <TableCell className="text-xs whitespace-normal">
                <CostBadge job={job} />
              </TableCell>
            </TableRow>
          ))}
          <TableRow data-cost-total-row className="border-t-2">
            <TableCell className="font-medium">{d.cost.total}</TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {totals.notBilled ? plural(d.cost.notBilled, totals.notBilled, locale) : null}
            </TableCell>
            <TableCell className="text-xs tabular-nums" data-cost-total>
              {f(d.cost.totalLine, { settled: usd(totals.settledUsd), held: usd(totals.heldUsd) })}
              {totals.quotedUsd > 0 ? ` · ${f(d.cost.quote, { amount: usd(totals.quotedUsd) })}` : ""}
              {totals.unknown ? ` · ${d.cost.unknown}` : ""}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      {totals.awaiting ? (
        <p className="text-xs text-muted-foreground">{plural(d.cost.awaitingNote, totals.awaiting, locale)}</p>
      ) : null}
    </section>
  );
}
