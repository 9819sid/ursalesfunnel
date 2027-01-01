"use client";

import { useActionState, useState } from "react";

import { loginWithGoogle, loginWithMagicLink, loginWithPassword } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { Alert } from "@/components/ui/surface";
import { initialActionState } from "@/lib/actions";

type Props = {
  nextPath: string;
  googleEnabled: boolean;
  bannerError?: string;
};

export function LoginForm({ nextPath, googleEnabled, bannerError }: Props) {
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [passwordState, passwordAction, passwordPending] = useActionState(
    loginWithPassword,
    initialActionState,
  );
  const [magicState, magicAction, magicPending] = useActionState(
    loginWithMagicLink,
    initialActionState,
  );

  return (
    <div className="space-y-5">
      {bannerError ? <Alert variant="danger">{bannerError}</Alert> : null}

      <div
        role="tablist"
        aria-label="Sign-in method"
        className="grid grid-cols-2 rounded-md bg-slate-100 p-1 text-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "password"}
          onClick={() => setMode("password")}
          className={`rounded-sm py-1.5 font-medium transition-colors cursor-pointer ${
            mode === "password" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Email &amp; Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "magic"}
          onClick={() => setMode("magic")}
          className={`rounded-sm py-1.5 font-medium transition-colors cursor-pointer ${
            mode === "magic" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Magic Link
        </button>
      </div>

      {mode === "password" ? (
        <form action={passwordAction} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />
          {passwordState.message ? (
            <Alert variant={passwordState.ok ? "success" : "danger"}>{passwordState.message}</Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="login-email">Work email</Label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@leadops.local"
            />
            {passwordState.fieldErrors?.email?.[0] ? (
              <p className="text-xs text-red-600">{passwordState.fieldErrors.email[0]}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password">Password</Label>
            <Input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
            {passwordState.fieldErrors?.password?.[0] ? (
              <p className="text-xs text-red-600">{passwordState.fieldErrors.password[0]}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={passwordPending}>
            {passwordPending ? "Signing in..." : "Sign in"}
          </Button>
        </form>
      ) : (
        <form action={magicAction} className="space-y-4">
          <input type="hidden" name="next" value={nextPath} />
          {magicState.message ? (
            <Alert variant={magicState.ok ? "success" : "danger"}>{magicState.message}</Alert>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="magic-email">Work email</Label>
            <Input
              id="magic-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@leadops.local"
            />
            {magicState.fieldErrors?.email?.[0] ? (
              <p className="text-xs text-red-600">{magicState.fieldErrors.email[0]}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={magicPending}>
            {magicPending ? "Sending link..." : "Send magic link"}
          </Button>
        </form>
      )}

      {googleEnabled ? (
        <>
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-slate-400">Or</span>
            </div>
          </div>
          <form action={loginWithGoogle}>
            <input type="hidden" name="next" value={nextPath} />
            <Button type="submit" variant="outline" className="w-full">
              Continue with Google
            </Button>
          </form>
        </>
      ) : null}
    </div>
  );
}
