import { Badge } from "@/components/ui/surface";
import { formatDateTime } from "@/lib/utils";
import type { ActivityType } from "@/types/database";

export type TimelineActivity = {
  id: string;
  type: ActivityType;
  occurred_at: string;
  summary: string;
  outcome: string | null;
  actorEmail: string;
};

const ACTIVITY_VARIANT: Record<ActivityType, "neutral" | "info" | "success" | "warning" | "danger"> = {
  research: "info",
  score_change: "info",
  review: "warning",
  approval: "success",
  rejection: "danger",
  draft: "neutral",
  email_sent: "success",
  reply: "success",
  task: "warning",
  call: "info",
  note: "neutral",
  import: "neutral",
  status_change: "info",
};

export function ActivityTimeline({
  items,
  timeZone = "UTC",
}: {
  items: TimelineActivity[];
  timeZone?: string;
}) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">No activity recorded for this lead yet.</p>;
  }

  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
      {items.map((act) => (
        <li key={act.id} className="relative">
          <span
            aria-hidden="true"
            className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-400"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={ACTIVITY_VARIANT[act.type]}>{act.type.replace("_", " ")}</Badge>
            <span className="text-xs text-slate-500">
              {formatDateTime(act.occurred_at, timeZone)} · {act.actorEmail}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-900">{act.summary}</p>
          {act.outcome ? <p className="mt-0.5 text-xs text-slate-600">Outcome: {act.outcome}</p> : null}
        </li>
      ))}
    </ol>
  );
}
