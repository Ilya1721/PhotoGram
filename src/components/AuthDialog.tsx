"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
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
  onSuccess: (notice?: string) => void;
};

const featuredInterests = ["Music", "Video games", "Anime", "Photography", "Travel"];
const allInterests = [
  "Anime",
  "Art & design",
  "Books",
  "Cooking",
  "Film & TV",
  "Fitness",
  "Hiking",
  "Music",
  "Pets",
  "Photography",
  "Sports",
  "Technology",
  "Travel",
  "Video games",
];
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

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
  const [birthYear, setBirthYear] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [gender, setGender] = useState("");
  const [relationshipStatus, setRelationshipStatus] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [pendingInterests, setPendingInterests] = useState<string[]>([]);
  const [interestSearch, setInterestSearch] = useState("");
  const [interestPickerOpen, setInterestPickerOpen] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const isSignUp = mode === "signup";
  const currentYear = new Date().getFullYear();
  const filteredInterests = useMemo(
    () =>
      allInterests.filter((interest) =>
        interest.toLowerCase().includes(interestSearch.trim().toLowerCase()),
      ),
    [interestSearch],
  );

  function switchMode(nextMode: AuthMode) {
    setErrorMessage("");
    setNotice("");
    onModeChange(nextMode);
  }

  function getDateOfBirth() {
    if (!birthYear || !birthMonth || !birthDay) {
      throw new Error("Please enter your date of birth.");
    }

    const year = Number(birthYear);
    const month = Number(birthMonth);
    const day = Number(birthDay);
    const date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      date > new Date()
    ) {
      throw new Error("Please enter a valid date of birth.");
    }

    return `${birthYear}-${birthMonth.padStart(2, "0")}-${birthDay.padStart(2, "0")}`;
  }

  function handleProfilePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setProfilePhoto(null);
      setErrorMessage("Choose a JPG or PNG profile photo.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfilePhoto(null);
      setErrorMessage("The profile photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }
    setErrorMessage("");
    setProfilePhoto(file);
  }

  async function uploadProfilePhoto(userId: string, file: File) {
    const extension = file.type === "image/png" ? "png" : "jpg";
    const path = `${userId}/avatar.${extension}`;
    const { error: uploadError } = await client.storage
      .from("avatars")
      .upload(path, file, { cacheControl: "3600", upsert: true });
    if (uploadError) throw uploadError;

    const avatarUrl = client.storage.from("avatars").getPublicUrl(path).data.publicUrl;
    const { error: profileError } = await client
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", userId);
    if (profileError) throw profileError;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");
    setBusy(true);

    try {
      if (mode === "signin") {
        if (!email.trim().includes("@")) {
          throw new Error("Sign in with a nickname is not available yet. Use your account email address.");
        }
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
        const dateOfBirth = getDateOfBirth();
        if (
          !firstName.trim() ||
          !lastName.trim() ||
          !country.trim() ||
          !region.trim() ||
          !city.trim() ||
          !gender ||
          !relationshipStatus
        ) {
          throw new Error("Please complete all required profile fields.");
        }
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
              date_of_birth: dateOfBirth,
              country: country.trim(),
              region: region.trim(),
              city: city.trim(),
              gender,
              relationship_status: relationshipStatus,
              interests,
            },
          },
        });
        if (error) throw error;

        if (data.session) {
          if (profilePhoto && data.user) {
            try {
              await uploadProfilePhoto(data.user.id, profilePhoto);
            } catch (photoError) {
              onSuccess(
                `Your account was created, but the profile photo could not be saved: ${
                  photoError instanceof Error ? photoError.message : "please try again later."
                }`,
              );
              return;
            }
          }
          onSuccess();
        } else {
          setNotice(
            profilePhoto
              ? "Check your email to confirm your account, then sign in. You can add your profile photo from your profile."
              : "Check your email to confirm your account, then sign in.",
          );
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

  function openInterestPicker() {
    setPendingInterests(interests);
    setInterestSearch("");
    setInterestPickerOpen(true);
  }

  return (
    <div
      className="modal-backdrop"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        if (interestPickerOpen) setInterestPickerOpen(false);
        else onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`dialog auth-dialog${isSignUp ? " auth-dialog-signup" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="dialog-close" type="button" onClick={onClose} aria-label="Close">
          <Image src="/images/signup-close.svg" alt="" width={20} height={20} />
        </button>
        <h2 id="auth-dialog-title">{title}</h2>
        <p className="dialog-subtitle">{subtitle}</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignUp && (
            <div className="signup-fields">
              <div className="signup-row">
                <label className="field signup-field">
                  <span>Email</span>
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
                <label className="field signup-field">
                  <span>Password</span>
                  <input
                    autoComplete="new-password"
                    type="password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Use at least 8 characters"
                    minLength={8}
                    maxLength={72}
                  />
                </label>
              </div>

              <div className="signup-row">
                <label className="field signup-field">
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
                <label className="field signup-field">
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

              <div className="signup-row signup-row-birth">
                <label className="field signup-field">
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
                <div className="field signup-field">
                  <span>Date of birth</span>
                  <div className="signup-date-fields">
                    <select
                      className="signup-select"
                      aria-label="Birth year"
                      required
                      value={birthYear}
                      onChange={(event) => setBirthYear(event.target.value)}
                    >
                      <option value="" disabled>Year</option>
                      {Array.from({ length: currentYear - 1899 }, (_, index) => {
                        const year = currentYear - index;
                        return <option key={year} value={year}>{year}</option>;
                      })}
                    </select>
                    <select
                      className="signup-select"
                      aria-label="Birth month"
                      required
                      value={birthMonth}
                      onChange={(event) => setBirthMonth(event.target.value)}
                    >
                      <option value="" disabled>Month</option>
                      {monthNames.map((month, index) => (
                        <option key={month} value={index + 1}>{month}</option>
                      ))}
                    </select>
                    <select
                      className="signup-select"
                      aria-label="Birth day"
                      required
                      value={birthDay}
                      onChange={(event) => setBirthDay(event.target.value)}
                    >
                      <option value="" disabled>Day</option>
                      {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                        <option key={day} value={day}>{day}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="signup-row signup-location-row">
                <label className="field signup-field">
                  <span>Country</span>
                  <span className="signup-input-wrap">
                    <input
                      autoComplete="country-name"
                      required
                      value={country}
                      onChange={(event) => setCountry(event.target.value)}
                      placeholder="Select country"
                      maxLength={100}
                    />
                    <Image src="/images/signup-chevron.svg" alt="" width={16} height={16} />
                  </span>
                </label>
                <label className="field signup-field">
                  <span>Region</span>
                  <span className="signup-input-wrap">
                    <input
                      autoComplete="address-level1"
                      required
                      value={region}
                      onChange={(event) => setRegion(event.target.value)}
                      placeholder="Select region"
                      maxLength={100}
                    />
                    <Image src="/images/signup-chevron.svg" alt="" width={16} height={16} />
                  </span>
                </label>
                <label className="field signup-field">
                  <span>City</span>
                  <span className="signup-input-wrap">
                    <input
                      autoComplete="address-level2"
                      required
                      value={city}
                      onChange={(event) => setCity(event.target.value)}
                      placeholder="Select city"
                      maxLength={100}
                    />
                    <Image src="/images/signup-chevron.svg" alt="" width={16} height={16} />
                  </span>
                </label>
              </div>

              <div className="signup-row">
                <label className="field signup-field">
                  <span>Gender</span>
                  <select
                    className="signup-select"
                    required
                    value={gender}
                    onChange={(event) => setGender(event.target.value)}
                  >
                    <option value="" disabled>Select gender</option>
                    <option>Woman</option>
                    <option>Man</option>
                    <option>Non-binary</option>
                    <option>Prefer not to say</option>
                  </select>
                </label>
                <label className="field signup-field">
                  <span>Relationship status</span>
                  <select
                    className="signup-select"
                    required
                    value={relationshipStatus}
                    onChange={(event) => setRelationshipStatus(event.target.value)}
                  >
                    <option value="" disabled>Select status</option>
                    <option>Single</option>
                    <option>Taken</option>
                    <option>Private</option>
                  </select>
                </label>
              </div>

              <fieldset className="signup-interests">
                <legend>Interests · Optional</legend>
                <div className="signup-interest-options">
                  {featuredInterests.map((interest) => {
                    const selected = interests.includes(interest);
                    return (
                      <button
                        className={`signup-interest-chip${selected ? " is-selected" : ""}`}
                        type="button"
                        aria-pressed={selected}
                        key={interest}
                        onClick={() =>
                          setInterests((current) =>
                            selected
                              ? current.filter((item) => item !== interest)
                              : [...current, interest],
                          )
                        }
                      >
                        {selected ? "✓ " : "+ "}{interest}
                      </button>
                    );
                  })}
                  <button
                    className="signup-more-chip"
                    type="button"
                    onClick={openInterestPicker}
                  >
                    More
                  </button>
                </div>
              </fieldset>

              <div className="signup-photo-row">
                <div>
                  <strong>Profile picture · Optional</strong>
                  <small>{profilePhoto ? profilePhoto.name : "JPG or PNG, up to 5 MB"}</small>
                </div>
                <label className="signup-upload-button">
                  Upload photo
                  <input
                    className="signup-file-input"
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handleProfilePhotoChange}
                  />
                </label>
              </div>

              {errorMessage && (
                <p className="form-message form-error" role="alert">{errorMessage}</p>
              )}
              {notice && (
                <p className="form-message form-notice" role="status">{notice}</p>
              )}

              <div className="signup-actions">
                <button className="button button-primary auth-submit" type="submit" disabled={busy}>
                  {busy ? "Please wait…" : "Create account"}
                </button>
                <p className="legal-copy">
                  By signing up, you agree to our Terms and Privacy Policy.
                </p>
              </div>
            </div>
          )}

          {!isSignUp && (
            <>
              {mode !== "update-password" && (
                <label className="field">
                  <span>{mode === "signin" ? "Nickname or email" : "Email address"}</span>
                  <input
                    autoComplete={mode === "signin" ? "username" : "email"}
                    type={mode === "signin" ? "text" : "email"}
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={mode === "signin" ? "Enter your nickname or email" : "you@example.com"}
                    maxLength={254}
                  />
                </label>
              )}

              {mode !== "reset" && (
                <label className="field">
                  <span>{mode === "update-password" ? "New password" : "Password"}</span>
                  <input
                    autoComplete={mode === "update-password" ? "new-password" : "current-password"}
                    type="password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={mode === "update-password" ? "Create a password" : "Enter your password"}
                    minLength={8}
                    maxLength={72}
                  />
                </label>
              )}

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
                <p className="form-message form-error" role="alert">{errorMessage}</p>
              )}
              {notice && (
                <p className="form-message form-notice" role="status">{notice}</p>
              )}

              <button className="button button-primary auth-submit" type="submit" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "signin"
                    ? "Sign in"
                    : mode === "reset"
                      ? "Send reset link"
                      : "Update password"}
              </button>
            </>
          )}
        </form>

        {!isSignUp && <div className="dialog-divider" />}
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
      {interestPickerOpen && (
        <div
          className="modal-backdrop interest-backdrop"
          onMouseDown={(event) => {
            event.stopPropagation();
            if (event.target === event.currentTarget) setInterestPickerOpen(false);
          }}
        >
          <section
            className="dialog interest-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="interest-picker-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="interest-dialog-heading">
              <h2 id="interest-picker-title">Browse interests</h2>
              <p>Choose the interests you’d like to add.</p>
            </header>
            <label className="interest-search">
              <Image src="/images/signup-search.svg" alt="" width={17} height={17} />
              <input
                type="search"
                value={interestSearch}
                onChange={(event) => setInterestSearch(event.target.value)}
                placeholder="Search interests"
                aria-label="Search interests"
              />
            </label>
            <div className="interest-catalog">
              <strong>All interests</strong>
              <div>
                {filteredInterests.map((interest) => {
                  const selected = pendingInterests.includes(interest);
                  return (
                    <button
                      className={`interest-option${selected ? " is-selected" : ""}`}
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      key={interest}
                      onClick={() =>
                        setPendingInterests((current) =>
                          selected
                            ? current.filter((item) => item !== interest)
                            : [...current, interest],
                        )
                      }
                    >
                      <span className="interest-checkbox" aria-hidden="true">
                        {selected ? "✓" : ""}
                      </span>
                      {interest}
                    </button>
                  );
                })}
                {filteredInterests.length === 0 && (
                  <p className="interest-empty">No matching interests.</p>
                )}
              </div>
            </div>
            <footer className="interest-dialog-actions">
              <button
                className="button button-secondary"
                type="button"
                onClick={() => setInterestPickerOpen(false)}
              >
                Cancel
              </button>
              <button
                className="button button-primary"
                type="button"
                onClick={() => {
                  setInterests(pendingInterests);
                  setInterestPickerOpen(false);
                }}
              >
                Done
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
