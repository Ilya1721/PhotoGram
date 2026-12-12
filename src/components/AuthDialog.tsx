"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import Image from "next/image";
import type { Database } from "@/lib/database.types";

export type AuthMode = "signin" | "signup" | "reset" | "update-password";

type Props = {
  client: SupabaseClient<Database>;
  mode: AuthMode;
  initialEmail: string;
  onClose: () => void;
  onModeChange: (mode: AuthMode) => void;
  onSuccess: () => void;
};

export function AuthDialog({
  client,
  mode,
  initialEmail,
  onClose,
  onModeChange,
  onSuccess,
}: Props) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const isSignUp = mode === "signup";

  function switchMode(nextMode: AuthMode) {
    setErrorMessage("");
    setNotice("");
    onModeChange(nextMode);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");
    setBusy(true);

    try {
      if (mode === "signin") {
        const { error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        onSuccess();
        return;
      }

      if (mode === "signup") {
        const normalizedUsername = username.trim().toLowerCase();
        if (!/^[a-z0-9_]{3,30}$/.test(normalizedUsername)) {
          throw new Error("Use 3–30 letters, numbers, or underscores for your nickname.");
        }

        const { data: existingProfile, error: lookupError } = await client
          .from("profiles")
          .select("id")
          .eq("username", normalizedUsername)
          .maybeSingle();

        if (lookupError) throw lookupError;
        if (existingProfile) throw new Error("That nickname is already taken.");

        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              username: normalizedUsername,
              first_name: firstName.trim(),
              last_name: lastName.trim(),
            },
          },
        });
        if (error) throw error;

        if (data.session) {
          onSuccess();
        } else {
          setNotice("Check your email to confirm your account, then sign in.");
        }
        return;
      }

      if (mode === "reset") {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setNotice("If an account exists for that email, a reset link is on its way.");
        return;
      }

      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      setNotice("Your password has been updated.");
      setPassword("");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === "signin"
      ? "Welcome back"
      : mode === "signup"
        ? "Make yourself at home"
        : mode === "reset"
          ? "Reset your password"
          : "Choose a new password";
  const subtitle =
    mode === "signin"
      ? "Sign in to see the moments you love."
      : mode === "signup"
        ? "Join PhotoGram and share your favorite moments."
        : mode === "reset"
          ? "We’ll email you a secure link to reset your password."
          : "Enter a new password for your account.";

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className={`dialog auth-dialog${isSignUp ? " auth-dialog-signup" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="dialog-close" type="button" onClick={onClose} aria-label="Close">
          <Image src="/images/close.svg" alt="" width={20} height={20} />
        </button>
        <h2 id="auth-dialog-title">{title}</h2>
        <p className="dialog-subtitle">{subtitle}</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <div className="name-fields">
              <label className="field">
                <span>First name</span>
                <input
                  autoComplete="given-name"
                  required
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="First name"
                  maxLength={60}
                />
              </label>
              <label className="field">
                <span>Last name</span>
                <input
                  autoComplete="family-name"
                  required
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  placeholder="Last name"
                  maxLength={60}
                />
              </label>
            </div>
          )}

          {isSignUp && (
            <label className="field">
              <span>Nickname</span>
              <input
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Choose a nickname"
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9_]{3,30}"
              />
            </label>
          )}

          {mode !== "update-password" && (
            <label className="field">
              <span>Email address</span>
              <input
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                maxLength={254}
              />
            </label>
          )}

          {mode !== "reset" && (
            <label className="field">
              <span>{mode === "update-password" ? "New password" : "Password"}</span>
              <input
                autoComplete={isSignUp ? "new-password" : "current-password"}
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isSignUp ? "Create a password" : "Enter your password"}
                minLength={8}
                maxLength={72}
              />
            </label>
          )}

          {isSignUp && <p className="field-hint">Use at least 8 characters.</p>}

          {mode === "signin" && (
            <button
              className="text-button forgot-link"
              type="button"
              onClick={() => switchMode("reset")}
            >
              Forgot password?
            </button>
          )}

          {errorMessage && (
            <p className="form-message form-error" role="alert">
              {errorMessage}
            </p>
          )}
          {notice && (
            <p className="form-message form-notice" role="status">
              {notice}
            </p>
          )}

          <button className="button button-primary auth-submit" type="submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : mode === "reset"
                    ? "Send reset link"
                    : "Update password"}
          </button>
        </form>

        {isSignUp && (
          <p className="legal-copy">
            By signing up, you agree to our Terms and Privacy Policy.
          </p>
        )}

        <div className="dialog-divider" />
        <p className="dialog-footer">
          {mode === "signin" ? (
            <>
              New to PhotoGram?{" "}
              <button className="text-button" type="button" onClick={() => switchMode("signup")}>
                Create an account
              </button>
            </>
          ) : mode === "signup" ? (
            <>
              Already have an account?{" "}
              <button className="text-button" type="button" onClick={() => switchMode("signin")}>
                Sign in
              </button>
            </>
          ) : (
            <button className="text-button" type="button" onClick={() => switchMode("signin")}>
              Back to sign in
            </button>
          )}
        </p>
      </section>
    </div>
  );
}
