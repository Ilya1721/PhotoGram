"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePhotoGram } from "@/components/PhotoGramShell";
import type { Database } from "@/lib/database.types";
import { getOrCreateConversation } from "@/lib/social";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type Post = Database["public"]["Tables"]["posts"]["Row"];

type ProfilePageProps = {
  username: string;
};

function formatCount(count: number) {
  return count.toLocaleString();
}

export function ProfilePage({ username }: ProfilePageProps) {
  const { client, user, setAuthMode, notify } = usePhotoGram();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const loadKey = `${username}:${user?.id ?? "public"}`;

  const loadProfile = useCallback(async (isActive: () => boolean) => {
    if (!client) {
      if (!isActive()) return;
      setLoadError("Connect PhotoGram to Supabase to view profiles.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    const profileResult = await client
      .from("profiles")
      .select("id, username, first_name, last_name, avatar_url, created_at, date_of_birth, country, region, city, gender, relationship_status, interests")
      .eq("username", username)
      .maybeSingle();

    if (!isActive()) return;
    if (profileResult.error) {
      setLoadError(profileResult.error.message);
      setLoading(false);
      return;
    }
    if (!profileResult.data) {
      setProfile(null);
      setLoadError("This profile doesn’t exist.");
      setLoading(false);
      return;
    }

    const target = profileResult.data;
    const [postsResult, followersResult, followingResult, subscriptionResult] =
      await Promise.all([
        client
          .from("posts")
          .select("id, user_id, image_path, caption, created_at")
          .eq("user_id", target.id)
          .order("created_at", { ascending: false }),
        client
          .from("subscriptions")
          .select("subscriber_id", { count: "exact", head: true })
          .eq("creator_id", target.id),
        client
          .from("subscriptions")
          .select("creator_id", { count: "exact", head: true })
          .eq("subscriber_id", target.id),
        user
          ? client
              .from("subscriptions")
              .select("creator_id")
              .eq("subscriber_id", user.id)
              .eq("creator_id", target.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

    if (!isActive()) return;
    const queryError =
      postsResult.error ??
      followersResult.error ??
      followingResult.error ??
      subscriptionResult.error;
    if (queryError) {
      setLoadError(queryError.message);
      setLoading(false);
      return;
    }

    setProfile(target);
    setPosts(postsResult.data ?? []);
    setFollowers(followersResult.count ?? 0);
    setFollowing(followingResult.count ?? 0);
    setIsSubscribed(Boolean(subscriptionResult.data));
    setLoading(false);
  }, [client, user, username]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => loadProfile(() => active));
    return () => {
      active = false;
    };
  }, [loadProfile, loadKey]);

  const fullName = profile ? `${profile.first_name} ${profile.last_name}`.trim() : "";
  const isOwnProfile = Boolean(profile && profile.id === user?.id);

  async function toggleSubscription() {
    if (!client || !profile) return;
    if (!user) {
      setAuthMode("signin");
      return;
    }
    if (isOwnProfile || actionBusy) return;

    setActionBusy(true);
    const result = isSubscribed
      ? await client
          .from("subscriptions")
          .delete()
          .eq("subscriber_id", user.id)
          .eq("creator_id", profile.id)
      : await client
          .from("subscriptions")
          .insert({ subscriber_id: user.id, creator_id: profile.id });

    if (result.error) {
      notify(result.error.message);
    } else {
      setIsSubscribed(!isSubscribed);
      setFollowers((count) => count + (isSubscribed ? -1 : 1));
    }
    setActionBusy(false);
  }

  async function startConversation() {
    if (!client || !profile) return;
    if (!user) {
      setAuthMode("signin");
      return;
    }
    if (isOwnProfile || actionBusy) return;

    setActionBusy(true);
    try {
      const conversationId = await getOrCreateConversation(client, user.id, profile.id);
      router.push(`/messages?conversation=${encodeURIComponent(conversationId)}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The conversation could not be opened.");
    } finally {
      setActionBusy(false);
    }
  }

  const postImages = useMemo(
    () =>
      new Map(
        posts.map((post) => [
          post.id,
          client?.storage.from("post-images").getPublicUrl(post.image_path).data.publicUrl ?? "",
        ]),
      ),
    [client, posts],
  );

  return (
    <main className="profile-page">
      {loading ? (
        <div className="feed-loading" role="status">
          <span className="loading-spinner" />
          <span>Loading profile…</span>
        </div>
      ) : loadError ? (
        <section className="state-card profile-state" role="alert">
          <h1>Profile unavailable</h1>
          <p>{loadError}</p>
          <Link className="button button-secondary" href="/">
            Back to feed
          </Link>
        </section>
      ) : profile ? (
        <>
          <section className="profile-overview" aria-label={`${profile.username}'s profile`}>
            {profile.avatar_url ? (
              <Image
                className="profile-photo"
                src={profile.avatar_url}
                alt=""
                width={112}
                height={112}
                unoptimized
              />
            ) : (
              <span className="profile-photo profile-photo-placeholder" aria-hidden="true">
                {profile.username.slice(0, 1).toUpperCase()}
              </span>
            )}
            <h1>{profile.username}</h1>
            <p className="profile-full-name">{fullName}</p>
            <div className="profile-stats" aria-label="Profile statistics">
              <span>
                <strong>{formatCount(posts.length)}</strong> {posts.length === 1 ? "post" : "posts"}
              </span>
              <span>
                <strong>{formatCount(followers)}</strong> {followers === 1 ? "subscriber" : "subscribers"}
              </span>
              <span>
                <strong>{formatCount(following)}</strong> following
              </span>
            </div>
            {!isOwnProfile && (
              <div className="profile-actions">
                <button
                  className={`button ${isSubscribed ? "button-secondary" : "button-primary"}`}
                  type="button"
                  aria-pressed={isSubscribed}
                  disabled={actionBusy}
                  onClick={() => void toggleSubscription()}
                >
                  {actionBusy ? "Please wait…" : isSubscribed ? "Subscribed" : "Subscribe"}
                </button>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void startConversation()}
                >
                  Send message
                </button>
              </div>
            )}
          </section>

          <section className="profile-posts" aria-labelledby="profile-posts-heading">
            <div className="profile-posts-heading">
              <h2 id="profile-posts-heading">Posts</h2>
              <span>{formatCount(posts.length)} {posts.length === 1 ? "photo" : "photos"}</span>
            </div>
            {posts.length > 0 ? (
              <div className="profile-post-grid">
                {posts.map((post) => (
                  <Link
                    className="profile-post"
                    key={post.id}
                    href={`/post/${encodeURIComponent(post.id)}`}
                    aria-label={`View post${post.caption ? `: ${post.caption}` : ""}`}
                  >
                    <Image
                      src={postImages.get(post.id) ?? ""}
                      alt={post.caption || `Photo by ${profile.username}`}
                      width={252}
                      height={252}
                      unoptimized
                    />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="state-card profile-empty">
                <h3>No photos yet</h3>
                <p>Photos shared by {profile.username} will appear here.</p>
                {isOwnProfile && (
                  <Link className="button button-primary" href="/">
                    Go to feed
                  </Link>
                )}
              </div>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}
