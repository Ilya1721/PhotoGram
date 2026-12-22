"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { ProfileAvatar } from "@/components/ProfileAvatar";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];

type Props = {
  client: SupabaseClient<Database>;
  currentUserId: string | null;
  onClose: () => void;
};

const interestOptions = ["Music", "Video games", "Anime", "Photography", "Travel"];

function ageFromBirthDate(value: string | null) {
  if (!value) return null;
  const birth = new Date(`${value}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  ) age -= 1;
  return age;
}

export function FindPeopleDialog({ client, currentUserId, onClose }: Props) {
  const [country, setCountry] = useState("");
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [ageFrom, setAgeFrom] = useState("");
  const [ageTo, setAgeTo] = useState("");
  const [gender, setGender] = useState("");
  const [relationship, setRelationship] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [results, setResults] = useState<Profile[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  function reset() {
    setCountry("");
    setRegion("");
    setCity("");
    setAgeFrom("");
    setAgeTo("");
    setGender("");
    setRelationship("");
    setInterests([]);
  }

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      let query = client
        .from("profiles")
        .select("id, username, first_name, last_name, avatar_url, date_of_birth, country, region, city, gender, relationship_status, interests, created_at");
      if (country.trim()) query = query.ilike("country", `%${country.trim()}%`);
      if (region.trim()) query = query.ilike("region", `%${region.trim()}%`);
      if (city.trim()) query = query.ilike("city", `%${city.trim()}%`);
      if (gender) query = query.eq("gender", gender);
      if (relationship) query = query.eq("relationship_status", relationship);
      if (interests.length) query = query.contains("interests", interests);
      if (currentUserId) query = query.neq("id", currentUserId);

      const { data, error: queryError } = await query.limit(50);
      if (queryError) throw queryError;
      const filtered = (data ?? []).filter((profile) => {
        const age = ageFromBirthDate(profile.date_of_birth);
        if (ageFrom && (age === null || age < Number(ageFrom))) return false;
        if (ageTo && (age === null || age > Number(ageTo))) return false;
        return true;
      });
      setResults(filtered);
      setSearched(true);
    } catch (queryError) {
      setError(queryError instanceof Error ? queryError.message : "The search could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="dialog find-people-dialog" role="dialog" aria-modal="true" aria-labelledby="find-people-title">
        <button className="dialog-close" type="button" aria-label="Close" onClick={onClose}>
          <Image src="/images/close.svg" alt="" width={18} height={18} />
        </button>
        <h2 id="find-people-title">{searched ? "Found matches" : "Find people"}</h2>
        <p className="dialog-subtitle">
          {searched
            ? `${results.length} ${results.length === 1 ? "person matches" : "people match"} your search.`
            : "Search by location, interests, and more."}
        </p>
        {!searched ? (
          <form className="find-people-form" onSubmit={(event) => void find(event)}>
            <div className="find-grid">
              <label className="field"><span>Country</span><input value={country} onChange={(event) => setCountry(event.target.value)} placeholder="Canada" /></label>
              <label className="field"><span>Region</span><input value={region} onChange={(event) => setRegion(event.target.value)} placeholder="British Columbia" /></label>
              <label className="field"><span>City</span><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Vancouver" /></label>
              <label className="field"><span>Age from</span><input type="number" min="18" max="120" value={ageFrom} onChange={(event) => setAgeFrom(event.target.value)} /></label>
              <label className="field"><span>Age to</span><input type="number" min="18" max="120" value={ageTo} onChange={(event) => setAgeTo(event.target.value)} /></label>
              <label className="field">
                <span>Gender</span>
                <select value={gender} onChange={(event) => setGender(event.target.value)}>
                  <option value="">Any gender</option>
                  <option>Woman</option>
                  <option>Man</option>
                  <option>Non-binary</option>
                  <option>Prefer not to say</option>
                </select>
              </label>
            </div>
            <fieldset className="relationship-picker">
              <legend>Relationship status</legend>
              <div>
                {["", "Single", "Taken"].map((option) => (
                  <button
                    className={relationship === option ? "relationship-option is-selected" : "relationship-option"}
                    type="button"
                    aria-pressed={relationship === option}
                    key={option || "Any"}
                    onClick={() => setRelationship(option)}
                  >
                    {option || "Any"}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="interest-picker">
              <legend>Interests <span>Choose one or more.</span></legend>
              <div>
                {interestOptions.map((interest) => (
                  <button
                    className={interests.includes(interest) ? "interest-chip is-selected" : "interest-chip"}
                    type="button"
                    aria-pressed={interests.includes(interest)}
                    key={interest}
                    onClick={() => toggleInterest(interest)}
                  >
                    {interests.includes(interest) ? "✓ " : "+ "}{interest}
                  </button>
                ))}
              </div>
            </fieldset>
            {error && <p className="dialog-error" role="alert">{error}</p>}
            <div className="find-people-actions">
              <button className="button button-secondary" type="button" onClick={reset}>Reset filters</button>
              <button className="button button-secondary" type="button" onClick={onClose}>Cancel</button>
              <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Finding…" : "Find"}</button>
            </div>
          </form>
        ) : (
          <div className="find-results">
            {results.length ? results.map((profile) => {
              const age = ageFromBirthDate(profile.date_of_birth);
              const location = [profile.city, profile.region, profile.country].filter(Boolean).join(", ");
              return (
                <article className="find-result" key={profile.id}>
                  <ProfileAvatar name={`${profile.first_name} ${profile.last_name}`} imageUrl={profile.avatar_url} size="large" />
                  <div>
                    <strong>{profile.first_name} {profile.last_name}</strong>
                    <Link href={`/profile/${encodeURIComponent(profile.username)}`} onClick={onClose}>@{profile.username}</Link>
                    {age !== null && <span>{age} years old{location ? ` · ${location}` : ""}</span>}
                    <div className="result-interests">
                      {(profile.interests ?? []).slice(0, 3).map((interest) => (
                        <span key={interest}>{interest}</span>
                      ))}
                    </div>
                  </div>
                  <Link className="button button-secondary" href={`/profile/${encodeURIComponent(profile.username)}`} onClick={onClose}>
                    View profile
                  </Link>
                </article>
              );
            }) : (
              <div className="state-card find-empty">
                <h3>No matches yet</h3>
                <p>Try widening your filters.</p>
                <button className="button button-secondary" type="button" onClick={() => setSearched(false)}>Edit filters</button>
              </div>
            )}
            {results.length > 0 && (
              <button className="text-button edit-search-button" type="button" onClick={() => setSearched(false)}>Edit filters</button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
