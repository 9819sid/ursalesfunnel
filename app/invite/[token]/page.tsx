import type { Metadata } from "next";
import Link from "next/link";

import { AcceptInvitationForm } from "@/components/auth/accept-invitation-form";
import { buttonVariants } from "@/components/ui/button";
import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/surface";
import { getCurrentUser } from "@/lib/auth/session";
import { acceptInvitationSchema } from "@/lib/validation/membership";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Workspace invitation",
};

type Params = Promise<{ token: string }>;

export default async function InvitePage({ params }: { params: Params }) {
  const { token } = await params;
  const validFormat = acceptInvitationSchema.safeParse({ token }).success;
  const user = await getCurrentUser();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>Workspace invitation</CardTitle>
          <CardDescription>LeadOps Intelligence</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!validFormat ? (
            <Alert variant="danger">This invitation link is malformed.</Alert>
          ) : !user ? (
            <>
              <p className="text-sm text-slate-600">
                Sign in with the email address that received this invitation to join the workspace.
              </p>
              <Link
                href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                className={buttonVariants({ className: "w-full" })}
              >
                Sign in to accept
              </Link>
            </>
          ) : (
            <AcceptInvitationForm token={token} userEmail={user.email ?? ""} />
          )}
        </CardContent>
      </Card>
    </main>
  );
}
