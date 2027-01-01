"use client";

import { useActionState, useState } from "react";

import { saveIcpVersionAction } from "@/app/(dashboard)/t/[tenant]/research-configs/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";
import type { IcpCriteria, IcpExclusions, IcpWeights } from "@/lib/validation/icp";
import { slugify } from "@/lib/validation/tenant";

export type IcpEditorInitial = {
  configKey?: string;
  name?: string;
  version?: number;
  criteria?: Partial<IcpCriteria>;
  exclusions?: Partial<IcpExclusions>;
  weights?: Partial<IcpWeights>;
  customQuestions?: string[];
};

type Props = {
  slug: string;
  initial?: IcpEditorInitial;
  lockKey?: boolean;
  editable: boolean;
};

export function IcpEditorForm({ slug, initial, lockKey = false, editable }: Props) {
  const boundAction = saveIcpVersionAction.bind(null, slug, !lockKey);
  const [state, action, pending] = useActionState(boundAction, initialActionState);

  const [name, setName] = useState(initial?.name ?? "");
  const [configKey, setConfigKey] = useState(initial?.configKey ?? "");
  const [keyTouched, setKeyTouched] = useState(lockKey);

  const [wIndustry, setWIndustry] = useState(initial?.weights?.industry ?? 25);
  const [wGeo, setWGeo] = useState(initial?.weights?.geography ?? 15);
  const [wSize, setWSize] = useState(initial?.weights?.size ?? 20);
  const [wRoles, setWRoles] = useState(initial?.weights?.roles ?? 20);
  const [wSignals, setWSignals] = useState(initial?.weights?.signals ?? 20);

  const weightSum = wIndustry + wGeo + wSize + wRoles + wSignals;

  return (
    <form action={action} className="space-y-6">
      {state.message ? (
        <Alert variant={state.ok ? "success" : "danger"}>{state.message}</Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="icp-name">ICP name</Label>
          <Input
            id="icp-name"
            name="name"
            required
            disabled={!editable}
            value={name}
            placeholder="US Mid-Market Dental Practices"
            onChange={(e) => {
              const v = e.target.value;
              setName(v);
              if (!keyTouched) setConfigKey(slugify(v));
            }}
          />
          {state.fieldErrors?.name?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.name[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="icp-key">Config key</Label>
          <Input
            id="icp-key"
            name="configKey"
            required
            readOnly={lockKey}
            disabled={!editable}
            value={configKey}
            placeholder="us-midmarket-dental"
            onChange={(e) => {
              setKeyTouched(true);
              setConfigKey(e.target.value.toLowerCase());
            }}
          />
          {state.fieldErrors?.configKey?.[0] ? (
            <p className="text-xs text-red-600">{state.fieldErrors.configKey[0]}</p>
          ) : null}
        </div>
      </div>

      <fieldset disabled={!editable} className="space-y-4 rounded-md border border-slate-200 p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Target criteria (comma or newline separated)
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="req-ind">Required industries</Label>
            <Input
              id="req-ind"
              name="requiredIndustries"
              defaultValue={(initial?.criteria?.requiredIndustries ?? []).join(", ")}
              placeholder="Dental Clinics, Orthodontics"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-ind">Preferred industries</Label>
            <Input
              id="pref-ind"
              name="preferredIndustries"
              defaultValue={(initial?.criteria?.preferredIndustries ?? []).join(", ")}
              placeholder="Multi-location DSOs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="geo">Geographies</Label>
            <Input
              id="geo"
              name="geographies"
              defaultValue={(initial?.criteria?.geographies ?? []).join(", ")}
              placeholder="New York, New Jersey, Connecticut"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="radius">Radius (miles, optional)</Label>
              <Input
                id="radius"
                name="radiusMiles"
                type="number"
                min={0}
                max={5000}
                defaultValue={initial?.criteria?.radiusMiles ?? ""}
                placeholder="50"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="size-bands">Company size bands</Label>
              <Input
                id="size-bands"
                name="sizeBands"
                defaultValue={(initial?.criteria?.sizeBands ?? []).join(", ")}
                placeholder="11-50, 51-200"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roles">Target decision-maker roles</Label>
            <Input
              id="roles"
              name="targetRoles"
              defaultValue={(initial?.criteria?.targetRoles ?? []).join(", ")}
              placeholder="Practice Manager, VP Operations, Owner"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="signals">Buying signals</Label>
            <Input
              id="signals"
              name="buyingSignals"
              defaultValue={(initial?.criteria?.buyingSignals ?? []).join(", ")}
              placeholder="Hiring hygienists, Opening 2nd clinic"
            />
          </div>
        </div>
      </fieldset>

      <fieldset disabled={!editable} className="space-y-4 rounded-md border border-slate-200 p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Hard exclusions (automatic disqualify)
        </legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ex-ind">Excluded industries</Label>
            <Input
              id="ex-ind"
              name="excludedIndustries"
              defaultValue={(initial?.exclusions?.industries ?? []).join(", ")}
              placeholder="Dental Insurance, Recruiting Agencies"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ex-dom">Excluded domains</Label>
            <Input
              id="ex-dom"
              name="excludedDomains"
              defaultValue={(initial?.exclusions?.domains ?? []).join(", ")}
              placeholder="competitor.com"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ex-geo">Excluded geographies</Label>
            <Input
              id="ex-geo"
              name="excludedGeographies"
              defaultValue={(initial?.exclusions?.geographies ?? []).join(", ")}
              placeholder="Outside North America"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ex-kw">Excluded keywords</Label>
            <Input
              id="ex-kw"
              name="excludedKeywords"
              defaultValue={(initial?.exclusions?.keywords ?? []).join(", ")}
              placeholder="student clinic, permanently closed"
            />
          </div>
        </div>
      </fieldset>

      <fieldset disabled={!editable} className="space-y-4 rounded-md border border-slate-200 p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Scoring weights (total:{" "}
          <span className={weightSum === 100 ? "text-emerald-700" : "text-red-600"}>
            {weightSum}/100
          </span>
          )
        </legend>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1">
            <Label htmlFor="w-ind">Industry</Label>
            <Input
              id="w-ind"
              name="weightIndustry"
              type="number"
              min={0}
              max={100}
              value={wIndustry}
              onChange={(e) => setWIndustry(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="w-geo">Geography</Label>
            <Input
              id="w-geo"
              name="weightGeography"
              type="number"
              min={0}
              max={100}
              value={wGeo}
              onChange={(e) => setWGeo(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="w-size">Size</Label>
            <Input
              id="w-size"
              name="weightSize"
              type="number"
              min={0}
              max={100}
              value={wSize}
              onChange={(e) => setWSize(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="w-roles">Roles</Label>
            <Input
              id="w-roles"
              name="weightRoles"
              type="number"
              min={0}
              max={100}
              value={wRoles}
              onChange={(e) => setWRoles(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="w-sig">Signals</Label>
            <Input
              id="w-sig"
              name="weightSignals"
              type="number"
              min={0}
              max={100}
              value={wSignals}
              onChange={(e) => setWSignals(Number(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="w-thresh">Review min</Label>
            <Input
              id="w-thresh"
              name="reviewThreshold"
              type="number"
              min={0}
              max={100}
              defaultValue={initial?.weights?.reviewThreshold ?? 60}
            />
          </div>
        </div>
        {state.fieldErrors?.weights?.[0] ? (
          <p className="text-xs text-red-600">{state.fieldErrors.weights[0]}</p>
        ) : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="custom-q">Custom research questions (one per line)</Label>
          <Textarea
            id="custom-q"
            name="customQuestions"
            disabled={!editable}
            defaultValue={(initial?.customQuestions ?? []).join("\n")}
            placeholder={"Do they operate more than 2 locations?\nWhich practice management software do they mention?"}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="icp-notes">Version notes (why this version changed)</Label>
          <Textarea
            id="icp-notes"
            name="notes"
            disabled={!editable}
            placeholder="e.g. Increased buying signal weight after Q1 feedback"
          />
        </div>
      </div>

      {editable ? (
        <Button type="submit" disabled={pending || weightSum !== 100}>
          {pending
            ? "Saving version..."
            : lockKey
              ? `Publish version v${(initial?.version ?? 0) + 1}`
              : "Create ICP configuration (v1)"}
        </Button>
      ) : (
        <p className="text-xs text-slate-500">
          Only workspace owners, admins and managers can create or version ICP configurations.
        </p>
      )}
    </form>
  );
}
