"use client";

import { useActionState, useState } from "react";

import { createWorkspaceAction } from "@/app/select-workspace/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";
import { slugify } from "@/lib/validation/tenant";

const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Australia/Sydney",
];

export function CreateWorkspaceForm() {
  const [state, action, pending] = useActionState(createWorkspaceAction, initialActionState);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <form action={action} className="space-y-4">
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ws-name">Customer name</Label>
          <Input
            id="ws-name"
            name="name"
            required
            value={name}
            placeholder="Acme Dental Supply"
            onChange={(e) => {
              const nextName = e.target.value;
              setName(nextName);
              if (!slugTouched) setSlug(slugify(nextName));
            }}
          />
          {state.fieldErrors?.name?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ws-slug">URL slug</Label>
          <Input
            id="ws-slug"
            name="slug"
            required
            value={slug}
            placeholder="acme-dental"
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
          {state.fieldErrors?.slug?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.slug[0]}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ws-website">Website (optional)</Label>
          <Input
            id="ws-website"
            name="website"
            type="url"
            placeholder="https://acmedental.example.com"
          />
          {state.fieldErrors?.website?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.website[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ws-tz">Timezone</Label>
          <Select id="ws-tz" name="timezone" defaultValue="UTC">
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
          {state.fieldErrors?.timezone?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.timezone[0]}</p>
          ) : null}
        </div>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Creating workspace..." : "Create customer workspace"}
      </Button>
    </form>
  );
}
