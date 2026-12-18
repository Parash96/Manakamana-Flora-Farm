// @vitest-environment node
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { LocalStore } from "@/data/localStore";
import { __setStoreForTests } from "@/data/store";
import { imageInfo } from "@/lib/imageInfo";
import { ogUrlFor } from "@/lib/ogImage";
import { saveImage, type ImageParts } from "@/lib/saveImage";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "mff-up-"));
  process.env.SESSION_SECRET = "s".repeat(40);
  process.env.ADMIN_PASSWORD_HASH = hashPassword("pw"); // sessions are checked against the account
  __setStoreForTests(new LocalStore({ dir }));
});
afterAll(async () => {
  delete process.env.SESSION_SECRET;
  delete process.env.ADMIN_PASSWORD_HASH;
  __setStoreForTests(undefined);
  await rm(dir, { recursive: true, force: true });
});

const img = (w: number, h: number, format: "webp" | "jpeg" | "png" | "gif") =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#7bc67b" } })
    .toFormat(format)
    .toBuffer()
    .then((b) => new Uint8Array(b));

/** What the admin's browser sends for one photo. */
const parts = async (format: "webp" | "jpeg" = "webp"): Promise<ImageParts> => ({
  480: await img(480, 320, format),
  960: await img(960, 640, format),
  1600: await img(1600, 1067, format),
  og: await img(1200, 630, "jpeg"),
});

describe("imageInfo", () => {
  it("reads format and size from JPEG, PNG and lossy, lossless and extended WebP headers", async () => {
    expect(imageInfo(await img(321, 123, "jpeg"))).toEqual({ format: "jpeg", width: 321, height: 123 });
    expect(imageInfo(await img(321, 123, "png"))).toEqual({ format: "png", width: 321, height: 123 });
    expect(imageInfo(await img(321, 123, "webp"))).toEqual({ format: "webp", width: 321, height: 123 });
    const lossless = new Uint8Array(await sharp(await img(77, 55, "png")).webp({ lossless: true }).toBuffer());
    expect(imageInfo(lossless)).toEqual({ format: "webp", width: 77, height: 55 });
    const alpha = new Uint8Array(
      await sharp({ create: { width: 90, height: 40, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).webp().toBuffer(),
    );
    expect(imageInfo(alpha)).toEqual({ format: "webp", width: 90, height: 40 });
  });
  it("returns null for other bytes", async () => {
    expect(imageInfo(new TextEncoder().encode("<svg/>"))).toBeNull();
    expect(imageInfo(await img(10, 10, "gif"))).toBeNull();
    expect(imageInfo(new Uint8Array(0))).toBeNull();
  });
});

describe("saveImage (local)", () => {
  it("writes 480/960/1600 webp files and the og jpg, returns url + srcset", async () => {
    const r = await saveImage(await parts(), "My Plant!", { ts: 123, dir });
    expect(r.url).toBe("/uploads/my-plant-123-960.webp");
    expect(r.srcset).toBe("/uploads/my-plant-123-480.webp 480w, /uploads/my-plant-123-960.webp 960w, /uploads/my-plant-123-1600.webp 1600w");
    expect((await readdir(dir)).sort()).toEqual(["my-plant-123-1600.webp", "my-plant-123-480.webp", "my-plant-123-960.webp", "my-plant-123-og.jpg"]);
    expect(ogUrlFor(r.url)).toBe("/uploads/my-plant-123-og.jpg");
  });
  it("stores JPEG variants as .jpg (browsers that cannot encode WebP)", async () => {
    const r = await saveImage(await parts("jpeg"), "jp", { ts: 1, dir });
    expect(r.url).toBe("/uploads/jp-1-960.jpg");
  });
  it("rejects non-images, PNG/GIF variants, mixed formats, oversize widths and a wrong og crop", async () => {
    const good = await parts();
    await expect(saveImage({ ...good, 480: new TextEncoder().encode("<svg/>") }, "x", { dir })).rejects.toThrow(/JPEG, PNG or WebP/);
    await expect(saveImage({ ...good, 480: await img(480, 320, "png") }, "x", { dir })).rejects.toThrow(/JPEG, PNG or WebP/);
    await expect(saveImage({ ...good, 480: await img(480, 320, "jpeg") }, "x", { dir })).rejects.toThrow(/one format/);
    await expect(saveImage({ ...good, 960: await img(1600, 900, "webp") }, "x", { dir })).rejects.toThrow(/960px/);
    await expect(saveImage({ ...good, og: await img(1200, 630, "webp") }, "x", { dir })).rejects.toThrow(/1200x630/);
  });
});

describe("POST /api/admin/upload", () => {
  const send = async (opts: { cookie?: boolean; parts?: Partial<Record<string, Uint8Array>>; slug?: string } = {}) => {
    const { POST } = await import("@/app/api/admin/upload/route");
    const fd = new FormData();
    for (const [k, v] of Object.entries(opts.parts ?? {})) if (v) fd.set(k, new Blob([v as BlobPart]), k);
    fd.set("slug", opts.slug ?? "route-test");
    const headers: Record<string, string> = {};
    if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${await createSession()}`;
    return POST(new Request("http://localhost/api/admin/upload", { method: "POST", body: fd, headers }));
  };
  const fields = async () => {
    const p = await parts();
    return { w480: p[480], w960: p[960], w1600: p[1600], og: p.og };
  };

  it("401 without a session", async () => {
    expect((await send({ parts: await fields() })).status).toBe(401);
  });
  it("415 for a non-image, 400 for a missing part, 413 for >4MB", async () => {
    expect((await send({ cookie: true, parts: { ...(await fields()), w480: new TextEncoder().encode("hello") } })).status).toBe(415);
    expect((await send({ cookie: true, parts: { ...(await fields()), og: undefined } })).status).toBe(400);
    expect((await send({ cookie: true, parts: { ...(await fields()), w1600: new Uint8Array(4 * 1024 * 1024 + 1) } })).status).toBe(413);
  });
  it("stores the photo for a signed-in owner", async () => {
    // saveImage writes to <cwd>/public/uploads; point cwd at a temp root
    const root = await mkdtemp(path.join(tmpdir(), "mff-root-"));
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    const res = await send({ cookie: true, parts: await fields(), slug: "Route Test" });
    cwd.mockRestore();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toMatch(/^\/uploads\/route-test-\d+-960\.webp$/);
    expect(body.srcset).toContain("480w");
    expect(await readdir(path.join(root, "public", "uploads"))).toHaveLength(4);
    await rm(root, { recursive: true, force: true });
  });
});
