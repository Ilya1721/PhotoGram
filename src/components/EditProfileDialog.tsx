"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { usePhotoGram } from "@/components/PhotoGramShell";

type Profile = {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  date_of_birth: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  gender: string | null;
  relationship_status: string | null;
  interests: string[];
};

type Props = {
  client: SupabaseClient<Database>;
  user: User;
  profile: Profile;
  onClose: () => void;
  onSaved: () => void;
};

const interestOptions = ["Music", "Video games", "Anime", "Photography", "Travel"];
const monthOptions = [
  ["01", "Jan"], ["02", "Feb"], ["03", "Mar"], ["04", "Apr"],
  ["05", "May"], ["06", "Jun"], ["07", "Jul"], ["08", "Aug"],
  ["09", "Sep"], ["10", "Oct"], ["11", "Nov"], ["12", "Dec"],
];

export function EditProfileDialog({ client, user, profile, onClose, onSaved }: Props) {
  const { notify } = usePhotoGram();
  const [username, setUsername] = useState(profile.username);
  const [firstName, setFirstName] = useState(profile.first_name);
  const [lastName, setLastName] = useState(profile.last_name);
  const [birthYear, setBirthYear] = useState(profile.date_of_birth?.slice(0, 4) ?? "");
  const [birthMonth, setBirthMonth] = useState(profile.date_of_birth?.slice(5, 7) ?? "");
  const [birthDay, setBirthDay] = useState(profile.date_of_birth?.slice(8, 10) ?? "");
  const [country, setCountry] = useState(profile.country ?? "");
  const [region, setRegion] = useState(profile.region ?? "");
  const [city, setCity] = useState(profile.city ?? "");
  const [gender, setGender] = useState(profile.gender ?? "");
  const [relationship, setRelationship] = useState(profile.relationship_status ?? "");
  const [interests, setInterests] = useState<string[]>(profile.interests ?? []);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  function toggleInterest(interest: string) {
    setInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  }

  function handleAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      notify("The profile photo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }
    setAvatarFile(file);
    setAvatarUrl(URL.createObjectURL(file));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
      notify("Nickname must be 3–30 characters using letters, numbers, and underscores.");
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      notify("First name and last name are required.");
      return;
    }
    if (birthYear || birthMonth || birthDay) {
      const year = Number(birthYear);
      const month = Number(birthMonth);
      const day = Number(birthDay);
      const birthDate = new Date(year, month - 1, day);
      if (
        !birthYear ||
        !birthMonth ||
        !birthDay ||
        birthDate.getFullYear() !== year ||
        birthDate.getMonth() !== month - 1 ||
        birthDate.getDate() !== day ||
        birthDate > new Date()
      ) {
        notify("Please enter a valid date of birth.");
        return;
      }
    }
    if (newPassword || repeatPassword || currentPassword) {
      if (!currentPassword || !newPassword) {
        notify("Enter your current and new password, or leave all password fields blank.");
        return;
      }
      if (newPassword.length < 8) {
        notify("Your new password must be at least 8 characters.");
        return;
      }
      if (newPassword !== repeatPassword) {
        notify("The new passwords do not match.");
        return;
      }
    }

    setBusy(true);
    try {
      const dateOfBirth = birthYear && birthMonth && birthDay
        ? `${birthYear}-${birthMonth}-${birthDay}`
        : null;
      let nextAvatarUrl = profile.avatar_url;
      if (avatarFile) {
        const extension = avatarFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${user.id}/avatar.${extension}`;
        const upload = await client.storage
          .from("avatars")
          .upload(path, avatarFile, { cacheControl: "3600", upsert: true });
        if (upload.error) throw upload.error;
        nextAvatarUrl = client.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }

      if (newPassword) {
        if (!user.email) throw new Error("This account does not have an email address.");
        const reauth = await client.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });
        if (reauth.error) throw reauth.error;
        const passwordUpdate = await client.auth.updateUser({ password: newPassword });
        if (passwordUpdate.error) throw passwordUpdate.error;
      }

      const { error } = await client
        .from("profiles")
        .update({
          username: cleanUsername,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          avatar_url: nextAvatarUrl,
          date_of_birth: dateOfBirth,
          country: country.trim() || null,
          region: region.trim() || null,
          city: city.trim() || null,
          gender: gender || null,
          relationship_status: relationship || null,
          interests,
        })
        .eq("id", user.id);
      if (error) throw error;

      notify("Your profile has been updated.");
      onSaved();
      onClose();
    } catch (error) {
      notify(error instanceof Error ? error.message : "The profile could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="dialog edit-profile-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-profile-title">
        <button className="dialog-close" type="button" aria-label="Close" onClick={onClose}>
          <Image src="/images/edit-close.svg" alt="" width={20} height={20} />
        </button>
        <h2 id="edit-profile-title">Edit profile</h2>
        <p className="dialog-subtitle">Update how you appear and what you share on PhotoGram.</p>
        <form className="profile-edit-form" onSubmit={(event) => void save(event)}>
          <div className="profile-edit-fields">
            <div className="profile-edit-row">
            <label className="field">
              <span>Nickname</span>
              <input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={30} />
            </label>
            <div className="field profile-birth-field">
              <span>Date of birth</span>
              <div className="profile-birth-date">
                <span className="profile-select-control">
                  <select aria-label="Birth year" value={birthYear} onChange={(event) => setBirthYear(event.target.value)}>
                    <option value="">Year</option>
                    {Array.from({ length: new Date().getFullYear() - 1899 }, (_, index) => {
                      const year = new Date().getFullYear() - index;
                      return <option key={year} value={year}>{year}</option>;
                    })}
                  </select>
                  <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
                </span>
                <span className="profile-select-control">
                  <select aria-label="Birth month" value={birthMonth} onChange={(event) => setBirthMonth(event.target.value)}>
                    <option value="">Month</option>
                    {monthOptions.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
                </span>
                <span className="profile-select-control">
                  <select aria-label="Birth day" value={birthDay} onChange={(event) => setBirthDay(event.target.value)}>
                    <option value="">Day</option>
                    {Array.from({ length: 31 }, (_, index) => {
                      const day = String(index + 1).padStart(2, "0");
                      return <option key={day} value={day}>{Number(day)}</option>;
                    })}
                  </select>
                  <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
                </span>
              </div>
            </div>
            </div>
            <div className="profile-edit-row">
            <label className="field">
              <span>First name</span>
              <input value={firstName} onChange={(event) => setFirstName(event.target.value)} />
            </label>
            <label className="field">
              <span>Last name</span>
              <input value={lastName} onChange={(event) => setLastName(event.target.value)} />
            </label>
            </div>
            <div className="profile-edit-row profile-edit-location-row">
            <label className="field">
              <span>Country</span>
              <span className="profile-select-control">
                <input value={country} onChange={(event) => setCountry(event.target.value)} placeholder="United States" />
                <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
              </span>
            </label>
            <label className="field">
              <span>Region</span>
              <span className="profile-select-control">
                <input value={region} onChange={(event) => setRegion(event.target.value)} placeholder="California" />
                <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
              </span>
            </label>
            <label className="field">
              <span>City</span>
              <span className="profile-select-control">
                <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="San Francisco" />
                <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
              </span>
            </label>
            </div>
            <div className="profile-edit-row">
            <label className="field">
              <span>Gender</span>
              <span className="profile-select-control">
                <select value={gender} onChange={(event) => setGender(event.target.value)}>
                  <option value="">Not specified</option>
                  <option>Woman</option>
                  <option>Man</option>
                  <option>Non-binary</option>
                  <option>Prefer not to say</option>
                </select>
                <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
              </span>
            </label>
            <label className="field">
              <span>Relationship status</span>
              <span className="profile-select-control">
                <select value={relationship} onChange={(event) => setRelationship(event.target.value)}>
                  <option value="">Not specified</option>
                  <option>Single</option>
                  <option>Taken</option>
                  <option>Private</option>
                </select>
                <Image src="/images/edit-chevron.svg" alt="" width={16} height={16} />
              </span>
            </label>
            </div>
          </div>
          <fieldset className="interest-picker">
            <legend>Interests <span>Optional</span></legend>
            <div>
              {interestOptions.map((interest) => (
                <button
                  className={interests.includes(interest) ? "interest-chip is-selected" : "interest-chip"}
                  type="button"
                  aria-pressed={interests.includes(interest)}
                  key={interest}
                  onClick={() => toggleInterest(interest)}
                >
                  <Image
                    src={interests.includes(interest) ? "/images/find-check.svg" : "/images/find-plus.svg"}
                    alt=""
                    width={14}
                    height={14}
                  />
                  {interest}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="avatar-edit-row">
            {avatarUrl ? (
              <Image className="avatar-edit-preview" src={avatarUrl} alt="" width={40} height={40} unoptimized />
            ) : (
              <span className="avatar-edit-preview avatar-edit-placeholder">{firstName.slice(0, 1).toUpperCase()}</span>
            )}
            <label className="avatar-edit-copy">
              <strong>Profile picture <span>Optional</span></strong>
              <small>JPG or PNG, up to 5 MB</small>
              <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatar} />
            </label>
            <label className="button button-secondary avatar-change-button">
              Change photo
              <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatar} />
            </label>
          </div>
          <fieldset className="password-edit">
            <legend>Change password <span>Leave blank to keep your password</span></legend>
            <div className="profile-edit-grid password-grid">
              <label className="field">
                <span>Current password</span>
                <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
              </label>
              <label className="field">
                <span>New password</span>
                <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="At least 8 characters" autoComplete="new-password" />
              </label>
              <label className="field">
                <span>Repeat password</span>
                <input type="password" value={repeatPassword} onChange={(event) => setRepeatPassword(event.target.value)} placeholder="Repeat new password" autoComplete="new-password" />
              </label>
            </div>
          </fieldset>
          <div className="profile-edit-actions">
            <button className="button button-secondary" type="button" onClick={onClose}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
