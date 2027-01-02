"use client";

import { useActionState } from "react";

import { addEvidenceAction } from "@/app/(dashboard)/t/[tenant]/companies/actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";

type Props = {
  slug: string;
  entityType: "company" | "contact" | "lead";
  entityId: string;
  revalidateUrl: string;
};

export function AddEvidenceForm({ slug, entityType, entityId, revalidateUrl }: Props) {
  const boundAction = addEvidenceAction.bind(null, slug, revalidateUrl);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-3 rounded-md border border-slate-200 bg-slate-50/70 p-4">
      <input type="hidden" name="entityType" value={entityType} />
      <input type="hidden" name="entityId" value={entityId} />
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
        Record sourced evidence
      </p>

      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="space-y-1">
        <Label htmlFor="ev-claim">Factual claim</Label>
        <Input
          id="ev-claim"
          name="claim"
          required
          placeholder="Operates 4 dental clinics in Manhattan and Brooklyn"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="ev-url">Source URL</Label>
          <Input
            id="ev-url"
            name="sourceUrl"
            type="url"
            required
            placeholder="https://brightsmile.example.com/locations"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ev-name">Source name</Label>
          <Input id="ev-name" name="sourceName" required placeholder="Company Locations Page" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ev-conf">Confidence (0–1)</Label>
          <Input
            id="ev-conf"
            name="confidence"
            type="number"
            step="0.05"
            min={0}
            max={1}
            defaultValue="0.85"
            required
          />
        </div>
      </div>

      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving..." : "Record evidence"}
      </Button>
    </form>
  );
}
