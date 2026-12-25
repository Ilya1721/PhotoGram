"use client";

import Image from "next/image";
import Link from "next/link";
import type { FindPeopleFilters, FindPeopleProfile } from "@/components/FindPeopleDialog";
import { ProfileAvatar } from "@/components/ProfileAvatar";

type Props = {
  profiles: FindPeopleProfile[];
  filters: FindPeopleFilters;
  onEditFilters: () => void;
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

function shortRegion(value: string) {
  return value === "British Columbia" ? "BC" : value;
}

export function FindPeopleResultsPage({ profiles, filters, onEditFilters }: Props) {
  const location = [filters.city, shortRegion(filters.region), filters.country]
    .filter(Boolean)
    .join(", ");
  const appliedFilters = [
    ...(location
      ? [{ label: location, icon: "/images/matches-pin.svg" }]
      : []),
    ...(filters.ageFrom || filters.ageTo
      ? [{
          label: filters.ageFrom && filters.ageTo
            ? `Ages ${filters.ageFrom}–${filters.ageTo}`
            : filters.ageFrom
              ? `Age ${filters.ageFrom}+`
              : `Up to age ${filters.ageTo}`,
          icon: "/images/matches-calendar.svg",
        }]
      : []),
    ...filters.interests.map((interest) => ({
      label: interest,
      icon: interest === "Music" ? "/images/matches-music.svg" : null,
    })),
    ...(filters.gender ? [{ label: filters.gender, icon: null }] : []),
    ...(filters.relationship ? [{ label: filters.relationship, icon: null }] : []),
  ];

  return (
    <main className="find-matches-page">
      <header className="find-matches-heading">
        <div>
          <h1>Found matches</h1>
          <p>
            {profiles.length} {profiles.length === 1 ? "person matches" : "people match"} your search.
          </p>
        </div>
        <button className="button button-secondary matches-edit-button" type="button" onClick={onEditFilters}>
          <Image src="/images/matches-sliders.svg" alt="" width={17} height={17} />
          Edit filters
        </button>
      </header>

      <section className="applied-filters" aria-label="Applied filters">
        <strong>Applied filters</strong>
        {appliedFilters.length ? (
          appliedFilters.map((filter) => (
            <span className="applied-filter-chip" key={`${filter.label}-${filter.icon ?? ""}`}>
              {filter.icon && <Image src={filter.icon} alt="" width={14} height={14} />}
              {filter.label}
            </span>
          ))
        ) : (
          <span className="applied-filter-empty">None</span>
        )}
      </section>

      <section className="matching-people" aria-label="Matching people">
        {profiles.length ? profiles.map((profile) => {
          const age = ageFromBirthDate(profile.date_of_birth);
          const profileLocation = [
            profile.city,
            profile.region,
          ].filter(Boolean).join(", ");
          const interests = profile.interests ?? [];
          return (
            <article className="match-profile-card" key={profile.id}>
              <span className="match-profile-avatar">
                <ProfileAvatar
                  name={`${profile.first_name} ${profile.last_name}`}
                  imageUrl={profile.avatar_url}
                  size="large"
                />
              </span>
              <div className="match-profile-details">
                <strong>{profile.first_name} {profile.last_name}</strong>
                <Link href={`/profile/${encodeURIComponent(profile.username)}`}>
                  @{profile.username}
                </Link>
                {(age !== null || profileLocation) && (
                  <span>
                    {age !== null && `${age} years old`}
                    {age !== null && profileLocation && " · "}
                    {profileLocation}
                  </span>
                )}
                {interests.length > 0 && (
                  <div className="match-profile-interests">
                    {interests.slice(0, 3).map((interest) => (
                      <span
                        className={filters.interests.includes(interest) ? "is-selected" : ""}
                        key={interest}
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <Link
                className="button button-secondary match-profile-link"
                href={`/profile/${encodeURIComponent(profile.username)}`}
              >
                <Image src="/images/matches-arrow.svg" alt="" width={17} height={17} />
                View profile
              </Link>
            </article>
          );
        }) : (
          <div className="state-card find-matches-empty">
            <h2>No matches yet</h2>
            <p>Try widening your filters.</p>
            <button className="button button-secondary" type="button" onClick={onEditFilters}>
              Edit filters
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
