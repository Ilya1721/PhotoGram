"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import type { FeedPost } from "@/lib/feed";
import { ProfileAvatar } from "@/components/ProfileAvatar";

type Props = {
  post: FeedPost;
  imageUrl: string;
  currentUserId: string | null;
  commentsOpen: boolean;
  onLike: (post: FeedPost) => void;
  onToggleComments: () => void;
  onComment: (postId: string, content: string) => Promise<boolean>;
  onDelete: (post: FeedPost) => void;
  onRequireAuth: () => void;
  onFeedback: (message: string) => void;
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
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: new Date(value).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export function PostCard({
  post,
  imageUrl,
  currentUserId,
  commentsOpen,
  onLike,
  onToggleComments,
  onComment,
  onDelete,
  onRequireAuth,
  onFeedback,
}: Props) {
  const [commentText, setCommentText] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const profile = post.profiles;
  const username = profile?.username ?? "PhotoGram member";
  const isLiked = currentUserId
    ? post.likes.some((like) => like.user_id === currentUserId)
    : false;
  const canDelete = currentUserId === post.user_id;
  const comments = [...post.comments].sort(
    (first, second) =>
      new Date(first.created_at).getTime() - new Date(second.created_at).getTime(),
  );

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = commentText.trim();
    if (!content) return;
    if (!currentUserId) {
      onRequireAuth();
      return;
    }

    setCommentBusy(true);
    try {
      if (await onComment(post.id, content)) setCommentText("");
    } finally {
      setCommentBusy(false);
    }
  }

  async function copyPostLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/post/${post.id}`);
      setMenuOpen(false);
      onFeedback("Post link copied.");
    } catch (error) {
      setMenuOpen(false);
      onFeedback(
        error instanceof Error ? `Could not copy the post link: ${error.message}` : "Could not copy the post link.",
      );
    }
  }

  return (
    <article className="post-card">
      <header className="post-header">
        <Link className="post-user-link" href={`/profile/${encodeURIComponent(username)}`}>
          <ProfileAvatar
            name={`${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || username}
            imageUrl={profile?.avatar_url}
          />
          <span className="post-author">
            <strong>{username}</strong>
            <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
          </span>
        </Link>
        <div className="post-menu-wrap">
          <button
            className="icon-button post-menu-trigger"
            type="button"
            aria-label="More post options"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Image src="/images/messages-more.svg" alt="" width={24} height={24} />
          </button>
          {menuOpen && (
            <div className="post-menu">
              <button type="button" onClick={copyPostLink}>
                Copy post link
              </button>
              {canDelete && (
                <button
                  type="button"
                  className="menu-danger"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(post);
                  }}
                >
                  Delete post
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <Link
        className="post-image-link"
        href={`/post/${encodeURIComponent(post.id)}`}
        aria-label={`View ${username}'s post`}
      >
        <Image
          className="post-image"
          src={imageUrl}
          alt={post.caption || `Photo by ${username}`}
          width={620}
          height={500}
          unoptimized
        />
      </Link>

      <div className="post-content">
        <div className="post-actions">
          <button
            className={`icon-button action-icon${isLiked ? " is-liked" : ""}`}
            type="button"
            aria-label={isLiked ? "Unlike post" : "Like post"}
            aria-pressed={isLiked}
            onClick={() => onLike(post)}
          >
            <Image src="/images/feed-like.svg" alt="" width={25} height={25} />
          </button>
          <button
            className="icon-button action-icon"
            type="button"
            aria-label={`${comments.length} comments`}
            aria-expanded={commentsOpen}
            onClick={onToggleComments}
          >
            <Image src="/images/feed-comment.svg" alt="" width={25} height={25} />
          </button>
        </div>
        <p className="like-count">
          {post.likes.length.toLocaleString()} {post.likes.length === 1 ? "like" : "likes"}
        </p>
        {post.caption && (
          <p className="post-caption">
            <strong>{username}</strong>
            <span>{post.caption}</span>
          </p>
        )}
        {comments.length > 0 && (
          <button className="text-button comments-toggle" type="button" onClick={onToggleComments}>
            {commentsOpen ? "Hide comments" : `View all ${comments.length} comments`}
          </button>
        )}

        {commentsOpen && (
          <section className="comments-panel" aria-label={`Comments on ${username}'s post`}>
            {comments.length === 0 ? (
              <p className="empty-comments">No comments yet. Start the conversation.</p>
            ) : (
              <ul className="comment-list">
                {comments.map((comment) => (
                  <li key={comment.id}>
                    <strong>{comment.profiles?.username ?? "PhotoGram member"}</strong>
                    <span>{comment.content}</span>
                  </li>
                ))}
              </ul>
            )}
            <form className="comment-form" onSubmit={submitComment}>
              <input
                aria-label="Write a comment"
                placeholder={currentUserId ? "Write a comment…" : "Sign in to join the conversation"}
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                maxLength={1000}
                readOnly={!currentUserId}
                onFocus={() => {
                  if (!currentUserId) onRequireAuth();
                }}
              />
              <button
                className="text-button"
                type="submit"
                disabled={!currentUserId || !commentText.trim() || commentBusy}
              >
                {commentBusy ? "Posting…" : "Post"}
              </button>
            </form>
          </section>
        )}
      </div>
    </article>
  );
}
