// @vitest-environment node
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
import { saveImage } from "@/lib/saveImage";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "mff-up-"));
  process.env.SESSION_SECRET = "s".repeat(40);
});
afterAll(async () => {
  delete process.env.SESSION_SECRET;
  await rm(dir, { recursive: true, force: true });
});

const png = (w = 2000, h = 1200) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#7bc67b" } }).png().toBuffer();

describe("saveImage (local)", () => {
  it("writes 480/960/1600 webp files and returns url + srcset", async () => {
    const r = await saveImage(await png(), "My Plant!", { ts: 123, dir });
    expect(r.url).toBe("/uploads/my-plant-123-960.webp");
    expect(r.srcset).toBe("/uploads/my-plant-123-480.webp 480w, /uploads/my-plant-123-960.webp 960w, /uploads/my-plant-123-1600.webp 1600w");
    const files = (await readdir(dir)).sort();
    expect(files).toEqual(["my-plant-123-1600.webp", "my-plant-123-480.webp", "my-plant-123-960.webp"]);
    const meta = await sharp(path.join(dir, "my-plant-123-480.webp")).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(480);
  });
  it("rejects non-image bytes and unsupported formats (even if named .jpg)", async () => {
    await expect(saveImage(Buffer.from("<svg/>"), "x", { dir })).rejects.toThrow();
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).gif().toBuffer();
    await expect(saveImage(gif, "x", { dir })).rejects.toThrow(/JPEG, PNG or WebP/);
  });
});

describe("POST /api/admin/upload", () => {
  const send = async (opts: { cookie?: boolean; file?: Blob; name?: string; slug?: string } = {}) => {
    const { POST } = await import("@/app/api/admin/upload/route");
    const fd = new FormData();
    if (opts.file) fd.set("file", opts.file, opts.name ?? "a.png");
    fd.set("slug", opts.slug ?? "route-test");
    const headers: Record<string, string> = {};
    if (opts.cookie) headers.cookie = `${SESSION_COOKIE}=${await createSession()}`;
    return POST(new Request("http://localhost/api/admin/upload", { method: "POST", body: fd, headers }));
  };
  it("401 without a session", async () => {
    expect((await send({ file: new Blob([await png()]) })).status).toBe(401);
  });
  it("415 for a non-image, 400 for no file, 413 for >4MB", async () => {
    expect((await send({ cookie: true, file: new Blob(["hello"], { type: "image/png" }) })).status).toBe(415);
    expect((await send({ cookie: true })).status).toBe(400);
    expect((await send({ cookie: true, file: new Blob([Buffer.alloc(4 * 1024 * 1024 + 1)]) })).status).toBe(413);
  });
  it("stores an image for a signed-in owner", async () => {
    // saveImage writes to <cwd>/public/uploads; point cwd at a temp root
    const root = await mkdtemp(path.join(tmpdir(), "mff-root-"));
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(root);
    const res = await send({ cookie: true, file: new Blob([await png()], { type: "image/png" }), slug: "Route Test" });
    cwd.mockRestore();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.url).toMatch(/^\/uploads\/route-test-\d+-960\.webp$/);
    expect(body.srcset).toContain("480w");
    expect(await readdir(path.join(root, "public", "uploads"))).toHaveLength(3);
    await rm(root, { recursive: true, force: true });
  });
});
