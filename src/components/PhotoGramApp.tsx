"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CreatePostDialog } from "@/components/CreatePostDialog";
import { PostCard } from "@/components/PostCard";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { FindPeopleDialog } from "@/components/FindPeopleDialog";
import { FindPeopleResultsPage } from "@/components/FindPeopleResultsPage";
import type { FindPeopleFilters, FindPeopleProfile } from "@/components/FindPeopleDialog";
import { EditProfileDialog } from "@/components/EditProfileDialog";
import { usePhotoGram } from "@/components/PhotoGramShell";
import { createFeedQuery, type FeedPost } from "@/lib/feed";

export function PhotoGramApp() {
  const { client, user, profile, setAuthMode, notify, displayName, username, refreshProfile } = usePhotoGram();
  const router = useRouter();
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [feedError, setFeedError] = useState("");
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [findPeopleOpen, setFindPeopleOpen] = useState(false);
  const [findSearch, setFindSearch] = useState<{
    profiles: FindPeopleProfile[];
    filters: FindPeopleFilters;
  } | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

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

  const currentProfile = profile?.id === user?.id ? profile : null;

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAuthMode(null);
        setCreatePostOpen(false);
        setFindPeopleOpen(false);
        setEditProfileOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [setAuthMode]);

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

  return (
    <>
      {findSearch && !findPeopleOpen ? (
        <FindPeopleResultsPage
          profiles={findSearch.profiles}
          filters={findSearch.filters}
          onEditFilters={() => setFindPeopleOpen(true)}
        />
      ) : (
      <div className="feed-layout">
        <aside className="feed-shortcuts" aria-label="PhotoGram shortcuts">
          <button
            className="feed-shortcut feed-shortcut-primary"
            type="button"
            onClick={() => {
              if (!user) setAuthMode("signin");
              else setCreatePostOpen(true);
            }}
          >
            <Image src="/images/feed-create.svg" alt="" width={20} height={20} />
            <span>Create post</span>
          </button>
          <button
            className="feed-shortcut"
            type="button"
            onClick={() => {
              if (!user) setAuthMode("signin");
              else router.push("/messages");
            }}
          >
            <Image src="/images/feed-messages.svg" alt="" width={20} height={20} />
            <span>Messages</span>
          </button>
          <button
            className="feed-shortcut"
            type="button"
            onClick={() => {
              if (!user) setAuthMode("signin");
              else setFindPeopleOpen(true);
            }}
          >
            <Image src="/images/feed-find.svg" alt="" width={20} height={20} />
            <span>Find people</span>
          </button>
          <button
            className="feed-shortcut"
            type="button"
            onClick={() => {
              if (!user) setAuthMode("signin");
              else setEditProfileOpen(true);
            }}
          >
            <Image src="/images/feed-edit.svg" alt="" width={20} height={20} />
            <span>Edit profile</span>
          </button>
        </aside>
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
              <Image src="/images/feed-create.svg" alt="" width={20} height={20} />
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
      {findPeopleOpen && client && (
        <FindPeopleDialog
          client={client}
          currentUserId={user?.id ?? null}
          initialFilters={findSearch?.filters ?? null}
          onClose={() => setFindPeopleOpen(false)}
          onResults={(profiles, filters) => {
            setFindSearch({ profiles, filters });
            setFindPeopleOpen(false);
          }}
        />
      )}
      {editProfileOpen && client && user && profile && (
        <EditProfileDialog
          client={client}
          user={user}
          profile={profile}
          onClose={() => setEditProfileOpen(false)}
          onSaved={async () => {
            await loadFeed();
            await refreshProfile();
          }}
        />
      )}

    </>
  );
}
