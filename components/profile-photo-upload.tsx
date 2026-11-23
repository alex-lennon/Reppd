"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

export function ProfilePhotoUpload({ currentPath }: { currentPath: string }) {
  const [path, setPath] = useState(currentPath);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);

  async function upload(file?: File) {
    setMessage("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choose a JPG, PNG or WebP photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMessage("Choose a photo under 10 MB.");
      return;
    }
    setUploading(true);
    try {
      const client = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      );
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) throw new Error("Sign in again before uploading.");
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const nextPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error } = await client.storage
        .from("athlete-photos")
        .upload(nextPath, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      setPath(nextPath);
      setMessage("Photo uploaded. Save your profile to publish it.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your photo could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <input type="hidden" name="photo_path" value={path} />
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={uploading}
        onChange={(event) => upload(event.currentTarget.files?.[0])}
      />
      {uploading && <span role="status">Uploading photo…</span>}
      {message && <span role="status">{message}</span>}
    </>
  );
}
