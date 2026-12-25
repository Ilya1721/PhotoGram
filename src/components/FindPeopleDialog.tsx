"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type FindPeopleProfile = Database["public"]["Tables"]["profiles"]["Row"];

export type FindPeopleFilters = {
  country: string;
  region: string;
  city: string;
  ageFrom: string;
  ageTo: string;
  gender: string;
  relationship: string;
  interests: string[];
};

type Profile = FindPeopleProfile;

type Props = {
  client: SupabaseClient<Database>;
  currentUserId: string | null;
  initialFilters: FindPeopleFilters | null;
  onClose: () => void;
  onResults: (profiles: Profile[], filters: FindPeopleFilters) => void;
};

const interestOptions = ["Music", "Video games", "Anime", "Photography", "Travel"];
const defaultFilters: FindPeopleFilters = {
  country: "Canada",
  region: "British Columbia",
  city: "Vancouver",
  ageFrom: "24",
  ageTo: "32",
  gender: "",
  relationship: "",
  interests: ["Music"],
};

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

export function FindPeopleDialog({
  client,
  currentUserId,
  initialFilters,
  onClose,
  onResults,
}: Props) {
  const startingFilters = initialFilters ?? defaultFilters;
  const [country, setCountry] = useState(startingFilters.country);
  const [region, setRegion] = useState(startingFilters.region);
  const [city, setCity] = useState(startingFilters.city);
  const [ageFrom, setAgeFrom] = useState(startingFilters.ageFrom);
  const [ageTo, setAgeTo] = useState(startingFilters.ageTo);
  const [gender, setGender] = useState(startingFilters.gender);
  const [relationship, setRelationship] = useState(startingFilters.relationship);
  const [interests, setInterests] = useState<string[]>(startingFilters.interests);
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
      onResults(filtered, {
        country,
        region,
        city,
        ageFrom,
        ageTo,
        gender,
        relationship,
        interests,
      });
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
        <header className="find-people-heading">
          <span className="find-search-badge">
            <Image src="/images/find-search.svg" alt="" width={22} height={22} />
          </span>
          <div>
            <h2 id="find-people-title">Find people</h2>
            <p className="dialog-subtitle">Search by location, interests, and more.</p>
          </div>
          <button className="find-dialog-close" type="button" aria-label="Close" onClick={onClose}>
            <Image src="/images/find-close.svg" alt="" width={18} height={18} />
          </button>
        </header>
        <div className="find-people-divider" />
        <form className="find-people-form" onSubmit={(event) => void find(event)}>
            <div className="find-grid">
              <label className="field find-location-field"><span>Country</span><span className="find-location-control"><input value={country} onChange={(event) => setCountry(event.target.value)} /><Image src="/images/find-chevron.svg" alt="" width={16} height={16} /></span></label>
              <label className="field find-location-field"><span>Region</span><span className="find-location-control"><input value={region} onChange={(event) => setRegion(event.target.value)} /><Image src="/images/find-chevron.svg" alt="" width={16} height={16} /></span></label>
              <label className="field find-location-field"><span>City</span><span className="find-location-control"><input value={city} onChange={(event) => setCity(event.target.value)} /><Image src="/images/find-chevron.svg" alt="" width={16} height={16} /></span></label>
              <label className="field"><span>Age from</span><input type="number" min="18" max="120" value={ageFrom} onChange={(event) => setAgeFrom(event.target.value)} /></label>
              <label className="field"><span>Age to</span><input type="number" min="18" max="120" value={ageTo} onChange={(event) => setAgeTo(event.target.value)} /></label>
              <label className="field find-gender-field">
                <span>Gender</span>
                <span className="find-location-control">
                  <select value={gender} onChange={(event) => setGender(event.target.value)}>
                    <option value="">Any gender</option>
                    <option>Woman</option>
                    <option>Man</option>
                    <option>Non-binary</option>
                    <option>Prefer not to say</option>
                  </select>
                  <Image src="/images/find-chevron.svg" alt="" width={16} height={16} />
                </span>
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
            {error && <p className="dialog-error" role="alert">{error}</p>}
            <div className="find-people-actions">
              <button className="button button-secondary" type="button" onClick={reset}>Reset filters</button>
              <button className="button button-secondary" type="button" onClick={onClose}>Cancel</button>
              <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Finding…" : "Find"}</button>
            </div>
          </form>
      </section>
    </div>
  );
}
