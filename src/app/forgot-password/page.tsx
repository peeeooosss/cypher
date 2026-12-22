"use client";

import { FormEvent, useState } from "react";

const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_BILL_WHATSAPP_NUMBER ?? "919864854481").replace(/\D/g, "");

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmed = identifier.trim();
    const phone = trimmed.replace(/\D/g, "");
    const username = trimmed.toLowerCase().replace(/^@+/, "");
    if (phone.length !== 10 && !/^[a-z0-9_]{3,30}$/.test(username)) {
      setError("Enter a valid 10-digit mobile number or username.");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/forgot-password/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: trimmed }),
      });

      if (res.status === 404) {
        setError("Account not found");
        setIsSubmitting(false);
        return;
      }

      if (!res.ok) {
        setError("Something went wrong. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const message = encodeURIComponent(
        `Hi Admin, I forgot my CYPHR password. My username or registered phone number: ${trimmed}. Please help me reset it.`,
      );
      const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`;
      window.open(href, "_blank", "noopener,noreferrer");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-sm py-section">
      <section className="w-full max-w-2xl border border-line bg-paper-soft p-lg sm:p-xl">
        <p className="font-display text-title-md uppercase tracking-[-0.08em]">CYPHR</p>
        <h1 className="mt-xl font-display text-display-lg uppercase">Forgot Password</h1>
        <p className="mt-sm text-body-sm text-ink-muted">
          Enter your username or registered phone number. We&apos;ll open a message to the admin with it so they can help reset your password.
        </p>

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

          {error ? <p className="text-body-sm text-accent">{error}</p> : null}

          <button
            className="border border-accent bg-accent px-lg py-md text-button-md font-bold uppercase text-paper disabled:opacity-60"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Checking..." : "Contact Admin"}
          </button>
        </form>

        <p className="mt-xl text-body-sm text-ink-muted">
          Remembered it?{" "}
          <a
            className="font-bold uppercase text-ink underline decoration-accent underline-offset-4 hover:text-accent"
            href="/login"
          >
            Back to sign in
          </a>
        </p>
      </section>
    </main>
  );
}
