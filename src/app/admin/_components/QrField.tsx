"use client";

import { useRef, useState } from "react";
import { makeUploadParts, UnreadableImage, uploadErrorMessage } from "../_lib/imageUpload";
import { SessionExpired } from "../_lib/failure";
import { btnGhost, errorText } from "./ui";

/** One QR image, through the same upload route as product photos. The stored value is our own upload URL (or ""). */
export function QrField({ label, url, onChange, slug }: { label: string; url: string; onChange: (url: string) => void; slug: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; expired: boolean } | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      for (const [k, part] of Object.entries(await makeUploadParts(file))) fd.set(k, part);
      fd.set("slug", slug);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const body = (await res.json().catch(() => undefined)) as { url?: string; error?: string } | undefined;
      if (!res.ok || !body?.url) {
        setError({ text: uploadErrorMessage(res.status, body), expired: res.status === 401 });
        return;
      }
      onChange(body.url);
    } catch (e) {
      setError({ text: e instanceof UnreadableImage ? e.message : "Upload failed", expired: false });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {url ? (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={label} width={96} height={96} className="size-24 rounded-lg border border-base/15 bg-white object-contain" />
          <button type="button" className="min-h-11 text-sm font-medium text-red-800 underline" onClick={() => onChange("")}>
            Remove {label}
          </button>
        </div>
      ) : null}
      {error && <p role="alert" className={errorText}>{error.expired ? <SessionExpired /> : error.text}</p>}
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Upload ${label}`} className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <button type="button" className={btnGhost} disabled={busy} onClick={() => fileRef.current?.click()}>
        {busy ? "Uploading…" : url ? "Replace image" : "Upload image"}
      </button>
    </div>
  );
}
