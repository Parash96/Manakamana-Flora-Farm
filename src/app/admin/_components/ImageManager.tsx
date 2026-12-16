"use client";

import { useRef, useState } from "react";
import type { ProductImage } from "@/data/types";
import { makeUploadParts, UnreadableImage, uploadErrorMessage } from "../_lib/imageUpload";
import { SessionExpired } from "../_lib/failure";
import { btnGhost, errorText } from "./ui";

export function ImageManager({
  images,
  onChange,
  slugHint,
  name,
}: {
  images: ProductImage[];
  onChange: (next: ProductImage[]) => void;
  slugHint: string;
  name: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; expired: boolean } | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      for (const [k, part] of Object.entries(await makeUploadParts(file))) fd.set(k, part);
      fd.set("slug", slugHint || name || "product");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const body = (await res.json().catch(() => undefined)) as { url?: string; error?: string } | undefined;
      if (!res.ok || !body?.url) {
        setError({ text: uploadErrorMessage(res.status, body), expired: res.status === 401 });
        return;
      }
      onChange([...images, { url: body.url, alt: name }]);
    } catch (e) {
      setError({ text: e instanceof UnreadableImage ? e.message : "Upload failed", expired: false });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      {images.map((img, i) => (
        <div key={img.url} className="flex items-start gap-3 rounded-xl border border-base/15 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.url} alt="" width={64} height={64} className="size-16 shrink-0 rounded-lg bg-base/10 object-cover" />
          <div className="min-w-0 flex-1 space-y-1">
            <label className="block text-sm font-medium" htmlFor={`alt-${i}`}>Photo {i + 1} description</label>
            <input
              id={`alt-${i}`}
              value={img.alt}
              onChange={(e) => onChange(images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
              className="min-h-11 w-full rounded-xl border border-base/25 bg-white px-3 text-base"
            />
            <div className="flex gap-3 text-sm">
              {i > 0 && (
                <button type="button" className="min-h-11 font-medium underline" onClick={() => onChange([images[i], ...images.filter((_, j) => j !== i)])}>
                  Make main photo
                </button>
              )}
              <button type="button" className="min-h-11 font-medium text-red-800 underline" onClick={() => onChange(images.filter((_, j) => j !== i))}>
                Remove photo {i + 1}
              </button>
            </div>
          </div>
        </div>
      ))}
      {error && <p role="alert" className={errorText}>{error.expired ? <SessionExpired /> : error.text}</p>}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Upload a photo"
        className="sr-only"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      <button type="button" className={btnGhost} disabled={busy} onClick={() => fileRef.current?.click()}>
        {busy ? "Uploading…" : "Add a photo"}
      </button>
    </div>
  );
}
