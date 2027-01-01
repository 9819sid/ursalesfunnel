import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/surface";
import { formatDateTime } from "@/lib/utils";

export type EvidenceItem = {
  id: string;
  claim: string;
  source_url: string;
  source_name: string;
  retrieved_at: string;
  confidence: number;
};

export function EvidenceList({
  items,
  timeZone = "UTC",
}: {
  items: EvidenceItem[];
  timeZone?: string;
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No sourced evidence recorded yet. Claims require a source URL, source name, retrieval date
        and confidence score.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
      {items.map((ev) => {
        const pct = Math.round(Number(ev.confidence) * 100);
        const variant = pct >= 80 ? "success" : pct >= 50 ? "info" : "warning";
        return (
          <li key={ev.id} className="space-y-1.5 p-3.5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-medium text-slate-900">{ev.claim}</p>
              <Badge variant={variant}>{pct}% confidence</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <a
                href={ev.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
              >
                {ev.source_name}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <span>Retrieved {formatDateTime(ev.retrieved_at, timeZone)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
