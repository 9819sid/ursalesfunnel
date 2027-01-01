"use client";

import { useActionState } from "react";

import { upsertCompanyAction } from "@/app/(dashboard)/t/[tenant]/companies/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";

export function CompanyForm({ slug }: { slug: string }) {
  const boundAction = upsertCompanyAction.bind(null, slug);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  return (
    <form action={action} className="space-y-4">
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="co-name">Company name</Label>
          <Input id="co-name" name="name" required placeholder="BrightSmile Dental Group" />
          {state.fieldErrors?.name?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="co-domain">Website or domain</Label>
          <Input
            id="co-domain"
            name="websiteOrDomain"
            required
            placeholder="https://brightsmile.example.com"
          />
          {state.fieldErrors?.websiteOrDomain?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.websiteOrDomain[0]}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="co-industry">Industry</Label>
          <Input id="co-industry" name="industry" placeholder="Dental Clinics" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="co-emp">Employees</Label>
          <Input id="co-emp" name="employeeCount" type="number" min={0} placeholder="45" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="co-size">Size band (optional)</Label>
          <Input id="co-size" name="sizeBand" placeholder="11-50" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="co-city">City</Label>
          <Input id="co-city" name="city" placeholder="New York" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="co-region">State / Region</Label>
          <Input id="co-region" name="region" placeholder="NY" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="co-country">Country</Label>
          <Input id="co-country" name="country" placeholder="United States" />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="co-summary">Summary (optional)</Label>
        <Textarea
          id="co-summary"
          name="summary"
          placeholder="Brief verified description of the business..."
        />
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Add / merge company"}
      </Button>
    </form>
  );
}
