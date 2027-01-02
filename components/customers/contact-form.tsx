"use client";

import { useActionState } from "react";

import { upsertContactAction } from "@/app/(dashboard)/t/[tenant]/companies/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";

export function ContactForm({ slug, companyId }: { slug: string; companyId: string }) {
  const boundAction = upsertContactAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="companyId" value={companyId} />
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ct-name">Full name</Label>
          <Input id="ct-name" name="fullName" required placeholder="Dr. Priya Patel" />
          {state.fieldErrors?.fullName?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.fullName[0]}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-title">Title</Label>
          <Input id="ct-title" name="title" placeholder="Practice Manager" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="ct-email">Email</Label>
          <Input id="ct-email" name="email" type="email" placeholder="priya@brightsmile.example.com" />
          {state.fieldErrors?.email?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.email[0]}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-phone">Phone</Label>
          <Input id="ct-phone" name="phone" placeholder="+1 212-555-0140" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-ver">Verification</Label>
          <Select id="ct-ver" name="verificationStatus" defaultValue="unverified">
            <option value="unverified">Unverified</option>
            <option value="verified">Verified</option>
            <option value="invalid">Invalid</option>
            <option value="unknown">Unknown</option>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ct-li">LinkedIn URL</Label>
          <Input
            id="ct-li"
            name="linkedinUrl"
            type="url"
            placeholder="https://www.linkedin.com/in/priya-patel"
          />
          {state.fieldErrors?.linkedinUrl?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.linkedinUrl[0]}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-src">Source</Label>
          <Input id="ct-src" name="source" defaultValue="manual" placeholder="Company team page" />
        </div>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Add / merge contact"}
      </Button>
    </form>
  );
}
