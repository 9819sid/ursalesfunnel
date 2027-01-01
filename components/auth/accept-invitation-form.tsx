"use client";

import { useActionState } from "react";

import { acceptInvitationAction } from "@/app/invite/[token]/actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";

export function AcceptInvitationForm({ token, userEmail }: { token: string; userEmail: string }) {
  const [state, action, pending] = useActionState(acceptInvitationAction, initialActionState);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.message ? <Alert variant="danger">{state.message}</Alert> : null}
      <p className="text-sm text-slate-600">
        Signed in as <span className="font-medium text-slate-900">{userEmail}</span>. Accept this
        invitation to join the customer workspace.
      </p>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Accepting..." : "Accept workspace invitation"}
      </Button>
    </form>
  );
}
