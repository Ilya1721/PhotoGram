"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import Image from "next/image";
import Link from "next/link";
import { AuthDialog, type AuthMode } from "@/components/AuthDialog";
import { CreatePostDialog } from "@/components/CreatePostDialog";
import { PostCard } from "@/components/PostCard";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { createFeedQuery, type FeedPost } from "@/lib/feed";
import { getSupabaseClient } from "@/lib/supabase";

type Profile = {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
};

export function PhotoGramApp() {
  const client = useMemo(() => getSupabaseClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [feedError, setFeedError] = useState("");
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  }, []);

  const loadFeed = useCallback(async () => {
    if (!client) return false;
    try {
      const { data, error } = await createFeedQuery(client);
      if (error) throw error;
      setFeedError("");
      setPosts(data ?? []);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The feed could not be loaded.";
      setFeedError(message);
      notify(message);
      setPosts([]);
      return false;
    }
  }, [client, notify]);

  useEffect(() => {
    if (!client) return;

    let active = true;
    const subscription = client.auth.onAuthStateChange((event, session) => {
      setProfile(null);
      setUser(session?.user ?? null);
      if (event === "PASSWORD_RECOVERY") setAuthMode("update-password");
    }).data.subscription;

    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        notify(error.message);
        return;
      }
      setUser(data.session?.user ?? null);
      if (window.location.hash.includes("type=recovery")) {
        setAuthMode("update-password");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [client, notify]);

  useEffect(() => {
    if (!client) return;
    let active = true;

    void Promise.resolve(createFeedQuery(client))
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setFeedError(error.message);
          setPosts([]);
          notify(error.message);
          return;
        }
        setFeedError("");
        setPosts(data ?? []);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "The feed could not be loaded.";
        setFeedError(message);
        setPosts([]);
        notify(message);
      });

    return () => {
      active = false;
    };
  }, [client, notify, user?.id]);

  useEffect(() => {
    if (!client || !user) {
      return;
    }

    let active = true;
    void client
      .from("profiles")
      .select("id, username, first_name, last_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          notify(error.message);
          return;
        }
        setProfile(data);
      });

    return () => {
      active = false;
    };
  }, [client, notify, user]);

  const currentProfile = profile?.id === user?.id ? profile : null;

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAuthMode(null);
        setCreatePostOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  async function handleLike(post: FeedPost) {
    if (!client) return;
    if (!user) {
      setAuthMode("signin");
      return;
    }

    const alreadyLiked = post.likes.some((like) => like.user_id === user.id);
    const result = alreadyLiked
      ? await client.from("likes").delete().eq("post_id", post.id).eq("user_id", user.id)
      : await client.from("likes").insert({ post_id: post.id, user_id: user.id });

    if (result.error) {
      notify(result.error.message);
      return;
    }
    await loadFeed();
  }

  async function handleComment(postId: string, content: string): Promise<boolean> {
    if (!client || !user) {
      setAuthMode("signin");
      return false;
    }

    const { error } = await client.from("comments").insert({
      post_id: postId,
      user_id: user.id,
      content,
    });
    if (error) {
      notify(error.message);
      return false;
    }
    await loadFeed();
    return true;
  }

  async function handleDelete(post: FeedPost) {
    if (!client || !user || !window.confirm("Delete this post? This cannot be undone.")) return;

    const { error } = await client.from("posts").delete().eq("id", post.id);
    if (error) {
      notify(error.message);
      return;
    }

    const { error: storageError } = await client.storage
      .from("post-images")
      .remove([post.image_path]);
    if (storageError) {
      notify(`The post was deleted, but its photo could not be removed: ${storageError.message}`);
    } else {
      notify("Your post was deleted.");
    }
    await loadFeed();
  }

  async function handleSignOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) {
      notify(error.message);
      return;
    }
    setProfile(null);
    notify("You’re signed out.");
  }

  const displayName = profile
    ? `${profile.first_name} ${profile.last_name}`
    : user?.user_metadata?.first_name
      ? `${user.user_metadata.first_name} ${user.user_metadata.last_name ?? ""}`.trim()
      : user?.email ?? "Your account";
  const username = profile?.username ?? user?.email?.split("@")[0] ?? "your account";

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" href="/" aria-label="PhotoGram home">
            <span className="brand-mark">
              <Image src="/images/sparkle.svg" alt="" width={20} height={20} />
            </span>
            <span>PhotoGram</span>
          </Link>
          <nav className="topbar-actions" aria-label="Account">
            {user ? (
              <>
                <span className="topbar-user">
                  <ProfileAvatar
                    name={displayName}
                    imageUrl={currentProfile?.avatar_url}
                  />
                  <span>{username}</span>
                </span>
                <button className="text-button" type="button" onClick={handleSignOut}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  className="text-button signin-link"
                  type="button"
                  onClick={() => setAuthMode("signin")}
                >
                  Sign in
                </button>
                <button
                  className="button button-primary signup-link"
                  type="button"
                  onClick={() => setAuthMode("signup")}
                >
                  Sign up
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      <div className="feed-layout">
        <section className="feed-column" aria-labelledby="feed-title">
          <div className="feed-heading">
            <div>
              <h1 id="feed-title">Your feed</h1>
              <p>A little inspiration, every day.</p>
            </div>
            <button
              className="button button-primary create-post-trigger"
              type="button"
              onClick={() => {
                if (!user) {
                  setAuthMode("signin");
                  return;
                }
                setCreatePostOpen(true);
              }}
            >
              <Image src="/images/plus.svg" alt="" width={20} height={20} />
              Create post
            </button>
          </div>

          {!client ? (
            <div className="state-card" role="alert">
              <h2>Connect PhotoGram to Supabase</h2>
              <p>
                Add the Supabase URL and publishable key to your environment variables, then
                restart the app.
              </p>
            </div>
          ) : posts === null ? (
            <div className="feed-loading" role="status">
              <span className="loading-spinner" />
              <span>Loading your feed…</span>
            </div>
          ) : feedError ? (
            <div className="state-card" role="alert">
              <h2>We couldn’t load the feed</h2>
              <p>{feedError}</p>
              <button className="button button-secondary" type="button" onClick={() => void loadFeed()}>
                Try again
              </button>
            </div>
          ) : posts.length === 0 ? (
            <div className="state-card empty-feed">
              <span className="empty-mark">
                <Image src="/images/sparkle.svg" alt="" width={24} height={24} />
              </span>
              <h2>Your feed is ready for its first moment</h2>
              <p>
                Be the first to share a photo, or invite a friend to join PhotoGram.
              </p>
              <button
                className="button button-primary"
                type="button"
                onClick={() => {
                  if (!user) {
                    setAuthMode("signup");
                    return;
                  }
                  setCreatePostOpen(true);
                }}
              >
                {user ? "Share your first photo" : "Create an account"}
              </button>
            </div>
          ) : (
            <div className="post-list">
              {posts.map((post) => {
                const { data } = client.storage
                  .from("post-images")
                  .getPublicUrl(post.image_path);
                return (
                  <PostCard
                    key={post.id}
                    post={post}
                    imageUrl={data.publicUrl}
                    currentUserId={user?.id ?? null}
                    commentsOpen={openComments === post.id}
                    onLike={handleLike}
                    onToggleComments={() =>
                      setOpenComments((open) => (open === post.id ? null : post.id))
                    }
                    onComment={handleComment}
                    onDelete={handleDelete}
                    onRequireAuth={() => setAuthMode("signin")}
                    onFeedback={notify}
                  />
                );
              })}
            </div>
          )}
        </section>

        <aside className="account-sidebar" aria-label="Your account">
          <div className="sidebar-profile">
            <ProfileAvatar
              name={user ? displayName : "PhotoGram"}
              imageUrl={currentProfile?.avatar_url ?? (!user ? "/images/account-avatar.png" : null)}
              size="large"
            />
            <div>
              {user ? (
                <>
                  <strong>{username}</strong>
                  <span>{displayName}</span>
                </>
              ) : (
                <>
                  <strong>Your account</strong>
                  <button
                    className="text-button sidebar-join"
                    type="button"
                    onClick={() => setAuthMode("signup")}
                  >
                    Join PhotoGram
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {authMode && client && (
        <AuthDialog
          client={client}
          mode={authMode}
          initialEmail={user?.email ?? ""}
          onClose={() => setAuthMode(null)}
          onModeChange={setAuthMode}
          onSuccess={() => {
            setAuthMode(null);
            notify("Welcome to PhotoGram.");
          }}
        />
      )}

      {createPostOpen && client && user && (
        <CreatePostDialog
          client={client}
          user={user}
          onClose={() => setCreatePostOpen(false)}
          onPublished={async () => {
            setCreatePostOpen(false);
            if (await loadFeed()) notify("Your photo is now in the feed.");
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setToast("")}>
            ×
          </button>
        </div>
      )}
    </main>
  );
}
