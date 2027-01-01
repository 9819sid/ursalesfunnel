import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/surface";
import { safeNextPath } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/auth/session";
import { hasPublicEnv, publicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
};

const ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed: "Sign-in link or OAuth callback failed. Please try again.",
  google_disabled: "Google sign-in is not enabled in this environment.",
  oauth_start_failed: "Could not start Google sign-in.",
  profile_missing: "Your staff profile could not be loaded. Contact a LeadOps administrator.",
};

type SearchParams = Promise<{ next?: string; error?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  if (!hasPublicEnv()) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-12">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>LeadOps Intelligence</CardTitle>
            <CardDescription>Supabase credentials are not configured yet.</CardDescription>
          </CardHeader>
          <CardContent>
            <Alert variant="warning">
              Create <code>.env.local</code> from <code>.env.example</code> with your Supabase URL
              and keys, then restart the server.
            </Alert>
          </CardContent>
        </Card>
      </main>
    );
  }

  const user = await getCurrentUser();
  if (user) redirect(nextPath);

  const env = publicEnv();
  const bannerError = params.error ? ERROR_MESSAGES[params.error] ?? "Sign-in failed." : undefined;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
          LeadOps Intelligence
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Staff sign in</h1>
        <p className="mt-1 text-sm text-slate-500">
          Internal B2B lead-generation CRM. Access is limited to authorized LeadOps staff.
        </p>
      </div>

      <Card>
        <CardContent className="pt-5">
          <LoginForm
            nextPath={nextPath}
            googleEnabled={env.googleAuthEnabled}
            bannerError={bannerError}
          />
        </CardContent>
      </Card>
    </main>
  );
}
