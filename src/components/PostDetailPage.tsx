"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePhotoGram } from "@/components/PhotoGramShell";
import { ProfilePage } from "@/components/ProfilePage";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { createPostDetailQuery, type PostDetail } from "@/lib/feed";
import { getOrCreateConversation } from "@/lib/social";

type Props = {
  postId: string;
};

function timeAgo(value: string) {
  const elapsed = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function PostDetailPage({ postId }: Props) {
  const { client, user, setAuthMode, notify } = usePhotoGram();
  const router = useRouter();
  const [post, setPost] = useState<PostDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [commentText, setCommentText] = useState("");
  const [busy, setBusy] = useState(false);

  const loadPost = useCallback(async (isActive: () => boolean = () => true) => {
    const requestPostId = postId;
    if (!client) {
      if (!isActive()) return;
      setLoadError("Connect PhotoGram to Supabase to view this post.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await createPostDetailQuery(client, requestPostId);
    if (!isActive()) return;
    if (error) {
      setLoadError(error.message);
    } else if (!data) {
      setLoadError("This post could not be found.");
    } else {
      setPost(data);
      setLoadError("");
    }
    setLoading(false);
  }, [client, postId]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => loadPost(() => active));
    return () => {
      active = false;
    };
  }, [loadPost]);

  const profileUsername = post?.profiles?.username ?? "";

  useEffect(() => {
    if (!profileUsername) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        router.push(`/profile/${encodeURIComponent(profileUsername)}`);
      }
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [profileUsername, router]);

  const imageUrl = useMemo(
    () =>
      client && post
        ? client.storage.from("post-images").getPublicUrl(post.image_path).data.publicUrl
        : "",
    [client, post],
  );
  const comments = useMemo(
    () =>
      [...(post?.comments ?? [])].sort(
        (first, second) =>
          new Date(first.created_at).getTime() - new Date(second.created_at).getTime(),
      ),
    [post],
  );
  const isLiked = Boolean(user && post?.likes.some((like) => like.user_id === user.id));

  async function toggleLike() {
    if (!client || !post) return;
    if (!user) {
      setAuthMode("signin");
      return;
    }

    const result = isLiked
      ? await client.from("likes").delete().eq("post_id", post.id).eq("user_id", user.id)
      : await client.from("likes").insert({ post_id: post.id, user_id: user.id });
    if (result.error) {
      notify(result.error.message);
      return;
    }
    await loadPost();
  }

  async function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !post) return;
    if (!user) {
      setAuthMode("signin");
      return;
    }

    const content = commentText.trim();
    if (!content || busy) return;
    setBusy(true);
    const { error } = await client.from("comments").insert({
      post_id: post.id,
      user_id: user.id,
      content,
    });
    if (error) {
      notify(error.message);
    } else {
      setCommentText("");
      await loadPost();
    }
    setBusy(false);
  }

  async function messageAuthor() {
    if (!client || !post) return;
    if (!user) {
      setAuthMode("signin");
      return;
    }
    if (user.id === post.user_id) return;

    try {
      const conversationId = await getOrCreateConversation(client, user.id, post.user_id);
      router.push(`/messages?conversation=${encodeURIComponent(conversationId)}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The conversation could not be opened.");
    }
  }

  return loading || loadError || !post ? (
    <main className="post-detail-page">
      {loading ? (
        <div className="feed-loading" role="status">
          <span className="loading-spinner" />
          <span>Loading post…</span>
        </div>
      ) : (
        <section className="state-card post-detail-state" role="alert">
          <h1>Post unavailable</h1>
          <p>{loadError || "This post could not be found."}</p>
          <Link className="button button-secondary" href="/">
            Back to feed
          </Link>
        </section>
      )}
    </main>
  ) : (
    <>
      <ProfilePage username={profileUsername} />
      <main className="post-detail-overlay">
        <Link
          className="post-detail-backdrop"
          href={`/profile/${encodeURIComponent(profileUsername)}`}
          aria-label="Close post"
        />
        <article className="post-detail-card" role="dialog" aria-modal="true" aria-label="Post details">
          <div className="post-detail-image">
            <Image
              src={imageUrl}
              alt={post.caption || `Photo by ${post.profiles?.username ?? "PhotoGram member"}`}
              fill
              sizes="(max-width: 760px) 100vw, 58vw"
              unoptimized
            />
          </div>
          <section className="post-detail-conversation">
            <header className="post-detail-header">
              <ProfileAvatar
                name={`${post.profiles?.first_name ?? ""} ${post.profiles?.last_name ?? ""}`.trim()}
                imageUrl={post.profiles?.avatar_url}
              />
              <div className="post-detail-author">
                <Link href={`/profile/${encodeURIComponent(post.profiles?.username ?? "")}`}>
                  {post.profiles?.username ?? "PhotoGram member"}
                </Link>
                <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
              </div>
              <Link className="post-detail-close" href={`/profile/${encodeURIComponent(profileUsername)}`} aria-label="Close post">
                <Image src="/images/post-detail-close.svg" alt="" width={20} height={20} />
              </Link>
            </header>

            <div className="post-detail-comments">
              {post.caption && (
                <div className="post-detail-comment">
                  <ProfileAvatar
                    name={post.profiles?.username ?? "PhotoGram member"}
                    imageUrl={post.profiles?.avatar_url}
                  />
                  <div>
                    <strong>{post.profiles?.username ?? "PhotoGram member"}</strong>
                    <p>{post.caption}</p>
                    <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
                  </div>
                </div>
              )}
              <h2>Comments</h2>
              {comments.length ? (
                comments.map((comment) => (
                  <div className="post-detail-comment" key={comment.id}>
                    <ProfileAvatar
                      name={comment.profiles?.username ?? "PhotoGram member"}
                      imageUrl={comment.profiles?.avatar_url}
                    />
                    <div>
                      <strong>{comment.profiles?.username ?? "PhotoGram member"}</strong>
                      <p>{comment.content}</p>
                      <time dateTime={comment.created_at}>{timeAgo(comment.created_at)}</time>
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-comments">No comments yet. Start the conversation.</p>
              )}
            </div>

            <div className="post-detail-actions">
              <div className="post-actions">
                <button
                  className={`icon-button action-icon${isLiked ? " is-liked" : ""}`}
                  type="button"
                  aria-label={isLiked ? "Unlike post" : "Like post"}
                  aria-pressed={isLiked}
                  onClick={() => void toggleLike()}
                >
                  <Image src="/images/post-detail-like.svg" alt="" width={26} height={26} />
                </button>
                {user?.id !== post.user_id && (
                  <button
                    className="icon-button action-icon"
                    type="button"
                    aria-label="Message post author"
                    onClick={() => void messageAuthor()}
                  >
                    <Image src="/images/post-detail-send.svg" alt="" width={25} height={25} />
                  </button>
                )}
              </div>
              <strong>{post.likes.length.toLocaleString()} {post.likes.length === 1 ? "like" : "likes"}</strong>
              <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
              <form className="post-detail-comment-form" onSubmit={(event) => void addComment(event)}>
                <input
                  aria-label="Add a comment"
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  placeholder={user ? "Add a comment…" : "Sign in to add a comment"}
                  maxLength={1000}
                  onFocus={() => {
                    if (!user) setAuthMode("signin");
                  }}
                  readOnly={!user}
                />
                <button
                  className="text-button"
                  type="submit"
                  disabled={!user || !commentText.trim() || busy}
                >
                  {busy ? "Publishing…" : "Publish"}
                </button>
              </form>
            </div>
          </section>
        </article>
      </main>
    </>
  );
}
