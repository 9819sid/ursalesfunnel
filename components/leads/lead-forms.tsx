"use client";

import { useActionState } from "react";

import {
  addActivityNoteAction,
  createCampaignAction,
  createLeadAction,
  updateLeadStatusAction,
} from "@/app/(dashboard)/t/[tenant]/leads/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";
import type { LeadStatus } from "@/types/database";

export function CreateCampaignForm({
  slug,
  icpOptions,
}: {
  slug: string;
  icpOptions: { id: string; label: string }[];
}) {
  const boundAction = createCampaignAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-3">
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="camp-name">Campaign name</Label>
          <Input id="camp-name" name="name" required placeholder="Q1 Northeast Dental Outreach" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="camp-icp">Target ICP version (optional)</Label>
          <Select id="camp-icp" name="icpConfigId" defaultValue="">
            <option value="">None</option>
            {icpOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Creating..." : "Create campaign"}
      </Button>
    </form>
  );
}

export function CreateLeadForm({
  slug,
  companies,
  campaigns,
}: {
  slug: string;
  companies: { id: string; name: string; domain: string }[];
  campaigns: { id: string; name: string }[];
}) {
  const boundAction = createLeadAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-3">
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="lead-company">Company</Label>
          <Select id="lead-company" name="companyId" required defaultValue="">
            <option value="" disabled>
              Select company…
            </option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.domain})
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="lead-campaign">Campaign (optional)</Label>
          <Select id="lead-campaign" name="campaignId" defaultValue="">
            <option value="">No campaign</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="lead-score">Initial fit score (0–100, optional)</Label>
          <Input id="lead-score" name="score" type="number" min={0} max={100} placeholder="75" />
        </div>
      </div>

      <Button type="submit" size="sm" disabled={pending || companies.length === 0}>
        {pending ? "Creating..." : "Create lead"}
      </Button>
    </form>
  );
}

export function LeadStatusForm({
  slug,
  leadId,
  currentStatus,
  canReview,
}: {
  slug: string;
  leadId: string;
  currentStatus: LeadStatus;
  canReview: boolean;
}) {
  const boundAction = updateLeadStatusAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="leadId" value={leadId} />
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="lead-status">Status</Label>
          <Select id="lead-status" name="status" defaultValue={currentStatus}>
            <option value="new">New</option>
            <option value="researching">Researching</option>
            <option value="review">Ready for review</option>
            <option value="disqualified">Disqualified</option>
            {canReview ? (
              <>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="enrolled">Enrolled</option>
              </>
            ) : null}
          </Select>
        </div>

        <div className="space-y-1">
          <Label htmlFor="lead-reason">Reason / notes (optional)</Label>
          <Input
            id="lead-reason"
            name="reason"
            placeholder="e.g. Verified 4-location dental group matching ICP"
          />
        </div>
      </div>

      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Updating..." : "Update status"}
      </Button>
    </form>
  );
}

export function AddActivityForm({ slug, leadId }: { slug: string; leadId: string }) {
  const boundAction = addActivityNoteAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4">
      <input type="hidden" name="leadId" value={leadId} />
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        Log note or manual activity
      </p>

      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="act-type">Type</Label>
          <Select id="act-type" name="type" defaultValue="note">
            <option value="note">Note</option>
            <option value="research">Research finding</option>
            <option value="call">Phone call log</option>
            <option value="review">Review comment</option>
          </Select>
        </div>
        <div className="sm:col-span-2 space-y-1">
          <Label htmlFor="act-outcome">Outcome (optional)</Label>
          <Input id="act-outcome" name="outcome" placeholder="e.g. Left voicemail / confirmed role" />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor="act-summary">Summary</Label>
        <Textarea
          id="act-summary"
          name="summary"
          required
          rows={2}
          placeholder="Record factual observations or next steps..."
        />
      </div>

      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Logging..." : "Add to timeline"}
      </Button>
    </form>
  );
}
