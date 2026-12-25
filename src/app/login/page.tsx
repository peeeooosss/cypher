"use client";

import { FormEvent, useRef, useState } from "react";
import { signIn } from "next-auth/react";

const ROLE_HOME: Record<string, string> = {
  ADMIN: "/admin",
  ORGANIZER: "/organizer",
  ARTIST: "/artist",
  JUDGE: "/judge",
};

const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_BILL_WHATSAPP_NUMBER ?? "919864854481").replace(/\D/g, "");
const WHATSAPP_HREF = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi CYPHR team, I need help with my account.",
)}`;

type Profile = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  role: "ADMIN" | "ORGANIZER" | "ARTIST" | "JUDGE";
  avatarUrl: string | null;
};

export default function LoginPage() {
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  // Credentials are passed explicitly (never read back from state) so a submit
  // always authenticates with what was typed, not with a stale render closure.
  const credentials = useRef({ identifier: "", password: "" });

  const [query] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams(),
  );
  const [signedUp] = useState(() => query.get("signup") === "success");

  async function redirectAfterSignIn() {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch("/api/auth/role", { cache: "no-store" });
        if (res.ok) {
          const { role }: { role: string | null } = await res.json();
          if (role) {
            window.location.assign(ROLE_HOME[role] ?? "/");
            return;
          }
        }
      } catch {
        if (attempt === 1) break;
      }
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
    window.location.assign("/");
  }

  async function finishSignIn(identifier: string, secret: string, profileId?: string) {
    setIsSubmitting(true);
    setError("");

    const result = await signIn("credentials", {
      identifier,
      password: secret,
      ...(profileId ? { profileId } : {}),
      redirect: false,
      callbackUrl: "/",
    });

    if (!result || result.error) {
      setIsSubmitting(false);
      setError("Invalid phone number, username, or password.");
      return;
    }

    await redirectAfterSignIn();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    setProfiles(null);

    const formData = new FormData(event.currentTarget);
    const formIdentifier = String(formData.get("identifier") ?? "").trim();
    const formPassword = String(formData.get("password") ?? "");

    setIdentifier(formIdentifier);
    setPassword(formPassword);
    credentials.current = { identifier: formIdentifier, password: formPassword };

    const result = await signIn("credentials", {
      identifier: formIdentifier,
      password: formPassword,
      redirect: false,
      callbackUrl: "/",
    });

    if (result && !result.error) {
      await redirectAfterSignIn();
      return;
    }

    try {
      const res = await fetch("/api/auth/signin-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: formIdentifier, password: formPassword }),
      });

      if (res.ok) {
        const { matches }: { matches: Profile[] } = await res.json();
        if (matches.length > 1) {
          setProfiles(matches);
          setIsSubmitting(false);
          return;
        }
      }
    } catch {
      setIsSubmitting(false);
      setError("Invalid phone number, username, or password.");
      return;
    }

    setIsSubmitting(false);
    setError("Invalid phone number, username, or password.");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-sm py-section">
      <section className="w-full max-w-2xl border border-line bg-paper-soft p-lg sm:p-xl">
        <p className="font-display text-title-md uppercase tracking-[-0.08em]">
          CYPHR
        </p>
        <h1 className="mt-xl font-display text-display-lg uppercase">
          Enter the circle
        </h1>
        <p className="mt-sm text-body-sm text-ink-muted">
          Sign in with your username or phone number to manage events, enter battles, or judge the floor.
        </p>

        {!profiles ? (
          <form className="mt-xl flex w-full flex-col gap-6" onSubmit={handleSubmit}>
            <label className="block w-full text-body-sm font-bold uppercase">
              Phone number or username
              <input
                required
                autoComplete="username"
                className="mt-sm block w-full border border-line bg-paper px-md py-md text-body-md outline-none focus:border-accent"
                name="identifier"
                placeholder="Username or 10-digit mobile number"
                type="text"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
              />
            </label>
            <label className="block w-full text-body-sm font-bold uppercase">
              Password
              <input
                required
                autoComplete="current-password"
                className="mt-sm block w-full border border-line bg-paper px-md py-md text-body-md outline-none focus:border-accent"
                minLength={8}
                name="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <span className="mt-xs block text-right">
                <a
                  className="font-normal normal-case text-ink-muted underline decoration-accent underline-offset-4 hover:text-accent"
                  href="/forgot-password"
                >
                  Forgot password?
                </a>
              </span>
            </label>

            {signedUp ? (
              <p className="text-body-sm font-bold uppercase text-ink">
                Account created. Sign in to enter the circle.
              </p>
            ) : null}

            {error ? <p className="text-body-sm text-accent">{error}</p> : null}

            <button
              className="w-full border border-accent bg-accent px-lg py-md text-button-md font-bold uppercase text-paper disabled:cursor-wait disabled:opacity-60"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? "Checking..." : "Sign in"}
            </button>
          </form>
        ) : (
          <div className="mt-xl">
            <p className="font-display text-title-md uppercase">Choose your profile</p>
            <p className="mt-sm text-body-sm text-ink-muted">
              This identifier has more than one profile. Pick which one to sign into.
            </p>

            <div className="mt-lg space-y-sm">
              {profiles.map((profile) => (
                <button
                  key={profile.id}
                  className="flex w-full items-center justify-between border border-line bg-paper px-lg py-md text-left hover:border-accent disabled:opacity-60"
                  disabled={isSubmitting}
                  onClick={() =>
                    void finishSignIn(credentials.current.identifier, credentials.current.password, profile.id)
                  }
                  type="button"
                >
                  <div>
                    <p className="font-bold uppercase">{profile.name ?? "Unnamed"}</p>
                    <p className="mt-xs font-mono text-[0.7rem] uppercase tracking-[0.15em] text-ink-muted">{profile.role}</p>
                  </div>
                  <span className="border border-accent px-md py-xs font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-accent">
                    {isSubmitting ? "..." : "Sign in"}
                  </span>
                </button>
              ))}
            </div>

            {error ? <p className="mt-md text-body-sm text-accent">{error}</p> : null}

            <button
              className="mt-lg font-mono text-body-sm uppercase text-ink-muted hover:text-accent"
              onClick={() => setProfiles(null)}
              type="button"
            >
              &larr; Use a different phone number or username
            </button>
          </div>
        )}

        <p className="mt-xl text-body-sm text-ink-muted">
          Don&apos;t have an account?{" "}
          <a className="font-bold uppercase text-ink underline decoration-accent underline-offset-4 hover:text-accent" href="/signup">
            Sign up
          </a>
        </p>

        <a
          className="mt-lg inline-block border border-line px-md py-sm font-mono text-[0.7rem] font-bold uppercase tracking-[0.15em] text-ink-muted hover:border-accent hover:text-accent"
          href={WHATSAPP_HREF}
          rel="noreferrer"
          target="_blank"
        >
          Contact admin on WhatsApp
        </a>
      </section>
    </main>
  );
}