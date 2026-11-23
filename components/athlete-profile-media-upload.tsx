"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotos = 5;
const maxPhotoBytes = 10 * 1024 * 1024;
const maxVideoBytes = 50 * 1024 * 1024;

function browserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}

export function AthleteProfileGallery({ currentPaths }: { currentPaths: string[] }) {
  const [paths, setPaths] = useState(currentPaths);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const previewUrls = useRef(new Set<string>());
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  useEffect(() => () => previewUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  async function upload(files: FileList | null) {
    setMessage("");
    if (!files?.length) return;
    if (paths.length + files.length > maxPhotos) {
      setMessage(`Choose up to ${maxPhotos} additional photos.`);
      return;
    }
    for (const file of Array.from(files)) {
      if (!photoTypes.includes(file.type) || file.size > maxPhotoBytes) {
        setMessage("Photos must be JPG, PNG or WebP files under 10 MB each.");
        return;
      }
    }
    setUploading(true);
    try {
      const client = browserClient();
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) throw new Error("Sign in again before uploading.");
      const added: string[] = [];
      const addedPreviews: Record<string, string> = {};
      for (const file of Array.from(files)) {
        const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
        const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error } = await client.storage.from("athlete-photos").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        added.push(path);
        addedPreviews[path] = URL.createObjectURL(file);
        previewUrls.current.add(addedPreviews[path]);
      }
      setPaths((previous) => [...previous, ...added]);
      setPreviews((previous) => ({ ...previous, ...addedPreviews }));
      setMessage("Photos uploaded. Save your profile to keep the changes.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your photos could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="athlete-profile-gallery">
      <input type="hidden" name="gallery_paths" value={JSON.stringify(paths)} />
      {paths.length > 0 && <div className="athlete-profile-gallery-grid">
        {paths.map((path, index) => (
          <figure key={path}>
            <img src={previews[path] || `/athlete-profile-media/${encodeURIComponent(path.split("/")[0])}/photo?path=${encodeURIComponent(path)}`} alt={`Profile photo ${index + 1}`} />
            <button type="button" onClick={() => { setPaths((previous) => previous.filter((item) => item !== path)); setPreviews((previous) => { const { [path]: removed, ...rest } = previous; if (removed) { URL.revokeObjectURL(removed); previewUrls.current.delete(removed); } return rest; }); }} aria-label={`Remove profile photo ${index + 1}`}>Remove</button>
          </figure>
        ))}
      </div>}
      {paths.length < maxPhotos && <label className="athlete-profile-photo-upload">
        Add photos
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading} onChange={(event) => { void upload(event.currentTarget.files); event.currentTarget.value = ""; }} />
      </label>}
      <small>{paths.length} of {maxPhotos} additional photos · JPG, PNG or WebP, up to 10 MB each</small>
      {uploading && <span role="status">Uploading photos…</span>}
      {message && <span role="status">{message}</span>}
    </div>
  );
}

export function AthleteProfileVideo({ currentPath }: { currentPath: string }) {
  const [path, setPath] = useState(currentPath);
  const [preview, setPreview] = useState("");
  const previewUrl = useRef("");
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);

  async function upload(file?: File) {
    setMessage("");
    if (!file) return;
    if (!["video/mp4", "video/quicktime"].includes(file.type) || file.size > maxVideoBytes) {
      setMessage("Choose an MP4 or MOV video under 50 MB.");
      return;
    }
    setUploading(true);
    try {
      const client = browserClient();
      const { data: { user }, error: userError } = await client.auth.getUser();
      if (userError || !user) throw new Error("Sign in again before uploading.");
      const extension = file.type === "video/mp4" ? "mp4" : "mov";
      const nextPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error } = await client.storage.from("athlete-profile-videos").upload(nextPath, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      setPath(nextPath);
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
      previewUrl.current = URL.createObjectURL(file);
      setPreview(previewUrl.current);
      setMessage("Video uploaded. Save your profile to keep the changes.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your video could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="athlete-profile-video">
      <input type="hidden" name="profile_video_path" value={path} />
      {path && <>
        <video controls preload="metadata" src={preview || `/athlete-profile-media/${encodeURIComponent(path.split("/")[0])}/video?path=${encodeURIComponent(path)}`} />
        <button type="button" onClick={() => { setPath(""); setPreview(""); if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); previewUrl.current = ""; }}>Remove video</button>
      </>}
      <label className="athlete-profile-photo-upload">
        {path ? "Replace video" : "Add video"}
        <input type="file" accept="video/mp4,video/quicktime" disabled={uploading} onChange={(event) => { void upload(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      </label>
      <small>MP4 or MOV, up to 50 MB</small>
      {uploading && <span role="status">Uploading video…</span>}
      {message && <span role="status">{message}</span>}
    </div>
  );
}
