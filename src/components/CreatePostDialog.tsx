"use client";

import { useEffect, useState, type DragEvent, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Image from "next/image";
import type { Database } from "@/lib/database.types";

type Props = {
  client: SupabaseClient<Database>;
  user: User;
  onClose: () => void;
  onPublished: () => Promise<void>;
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function CreatePostDialog({ client, user, onClose, onPublished }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function chooseFile(candidate: File | undefined) {
    setErrorMessage("");
    if (!candidate) return;
    if (!ACCEPTED_TYPES.includes(candidate.type)) {
      setFile(null);
      setPreviewUrl("");
      setErrorMessage("Choose a JPG, PNG, or WEBP image.");
      return;
    }
    if (candidate.size > MAX_FILE_SIZE) {
      setFile(null);
      setPreviewUrl("");
      setErrorMessage("Your photo must be 20 MB or smaller.");
      return;
    }
    setFile(candidate);
    setPreviewUrl(URL.createObjectURL(candidate));
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    chooseFile(event.dataTransfer.files[0]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (!file) {
      setErrorMessage("Choose a photo before publishing.");
      return;
    }

    setBusy(true);
    const extensionByType: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    const imagePath = `${user.id}/${crypto.randomUUID()}.${extensionByType[file.type]}`;

    try {
      const { error: uploadError } = await client.storage
        .from("post-images")
        .upload(imagePath, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: false,
        });
      if (uploadError) throw uploadError;

      const { error: postError } = await client.from("posts").insert({
        user_id: user.id,
        image_path: imagePath,
        caption: caption.trim(),
      });

      if (postError) {
        const { error: cleanupError } = await client.storage
          .from("post-images")
          .remove([imagePath]);
        if (cleanupError) {
          throw new Error(
            `${postError.message} The uploaded photo could not be cleaned up: ${cleanupError.message}`,
          );
        }
        throw postError;
      }

      await onPublished();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "The post could not be published.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section
        className="dialog create-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="dialog-close" type="button" onClick={onClose} aria-label="Close">
          <Image src="/images/close.svg" alt="" width={20} height={20} />
        </button>
        <h2 id="create-dialog-title">Create a post</h2>
        <p className="dialog-subtitle">Share a moment.</p>

        <form onSubmit={handleSubmit}>
          <label
            className={`upload-zone${previewUrl ? " has-preview" : ""}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <input
              className="visually-hidden"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => chooseFile(event.currentTarget.files?.[0])}
            />
            {previewUrl ? (
              <>
                <Image
                  className="upload-preview"
                  src={previewUrl}
                  alt="Selected photo preview"
                  width={384}
                  height={218}
                  unoptimized
                />
                <span className="change-photo">Choose a different photo</span>
              </>
            ) : (
              <>
                <span className="upload-icon-wrap">
                  <Image src="/images/upload.svg" alt="" width={24} height={24} />
                </span>
                <strong>Drag your photo here</strong>
                <span className="upload-subtitle">or choose a file from your device</span>
                <span className="button button-secondary choose-file">Choose file</span>
                <span className="upload-hint">JPG, PNG or WEBP · up to 20 MB</span>
              </>
            )}
          </label>

          <label className="field caption-field">
            <span>Caption</span>
            <textarea
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="Write a caption…"
              maxLength={2200}
              rows={3}
            />
          </label>

          {errorMessage && (
            <p className="form-message form-error" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="create-dialog-divider" />
          <div className="create-dialog-actions">
            <button className="button button-secondary" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="button button-primary" type="submit" disabled={busy || !file}>
              {busy ? "Publishing…" : "Publish"}
            </button>
          </div>
          <p className="create-hint">Your photo will appear in your feed.</p>
        </form>
      </section>
    </div>
  );
}
