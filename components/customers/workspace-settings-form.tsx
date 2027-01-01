"use client";

import { useActionState } from "react";

import { updateWorkspaceSettingsAction } from "@/app/(dashboard)/t/[tenant]/settings/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";

const TIMEZONES = [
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

type Props = {
  slug: string;
  name: string;
  website: string | null;
  timezone: string;
  editable: boolean;
};

export function WorkspaceSettingsForm({ slug, name, website, timezone, editable }: Props) {
  const boundAction = updateWorkspaceSettingsAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  const options = TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES];

  return (
    <form action={action} className="space-y-4">
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tenant-name">Workspace name</Label>
          <Input id="tenant-name" name="name" defaultValue={name} disabled={!editable} required />
          {state.fieldErrors?.name?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tenant-tz">Timezone</Label>
          <Select id="tenant-tz" name="timezone" defaultValue={timezone} disabled={!editable}>
            {options.map((tz) => (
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

      <div className="space-y-1.5">
        <Label htmlFor="tenant-website">Customer website</Label>
        <Input
          id="tenant-website"
          name="website"
          type="url"
          defaultValue={website ?? ""}
          placeholder="https://example.com"
          disabled={!editable}
        />
        {state.fieldErrors?.website?.[0] ? (
          <p className="text-xs text-red-600">{state.fieldErrors.website[0]}</p>
        ) : null}
      </div>

      {editable ? (
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save settings"}
        </Button>
      ) : (
        <p className="text-xs text-slate-500">Only workspace owners and admins can edit settings.</p>
      )}
    </form>
  );
}
