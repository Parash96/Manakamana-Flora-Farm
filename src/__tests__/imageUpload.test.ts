import { describe, expect, it } from "vitest";
import { coverCrop, fitWidth, fitWithin, uploadErrorMessage, UPLOAD_MAX_SIDE, TOO_LARGE_MESSAGE } from "@/app/admin/_lib/imageUpload";

describe("fitWithin", () => {
  it("scales the longest side down to 2000, keeping the aspect ratio", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3000, 6000)).toEqual({ width: 1000, height: 2000 });
  });
  it("never enlarges", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(UPLOAD_MAX_SIDE, 10)).toEqual({ width: UPLOAD_MAX_SIDE, height: 10 });
  });
  it("never rounds a side to 0", () => {
    expect(fitWithin(20000, 1)).toEqual({ width: 2000, height: 1 });
  });
});

describe("uploadErrorMessage", () => {
  it("413 says the photo is too large, even with a non-JSON body (Vercel's own 413 page)", () => {
    expect(uploadErrorMessage(413, undefined)).toBe("Photo too large — try a smaller photo");
    expect(uploadErrorMessage(413, { error: "Image is larger than 4 MB" })).toBe(TOO_LARGE_MESSAGE);
  });
  it("401 points to logging in again", () => {
    expect(uploadErrorMessage(401, { error: "Unauthorized" })).toMatch(/session expired/i);
  });
  it("other statuses use the server's message, else a generic one", () => {
    expect(uploadErrorMessage(415, { error: "Use a JPEG, PNG or WebP image" })).toBe("Use a JPEG, PNG or WebP image");
    expect(uploadErrorMessage(502, undefined)).toBe("Upload failed");
  });
});

describe("fitWidth", () => {
  it("scales to the slot width, never enlarges, never rounds to 0", () => {
    expect(fitWidth(3200, 2400, 960)).toEqual({ width: 960, height: 720 });
    expect(fitWidth(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(fitWidth(5000, 1, 480)).toEqual({ width: 480, height: 1 });
  });
});

describe("coverCrop", () => {
  it("centre-crops a tall photo to the 1200x630 share card", () => {
    expect(coverCrop(1000, 2000, 1200, 630)).toEqual({ sx: 0, sy: 738, sw: 1000, sh: 525 });
  });
  it("centre-crops a wide photo", () => {
    expect(coverCrop(4000, 1000, 1200, 630)).toEqual({ sx: 1048, sy: 0, sw: 1905, sh: 1000 });
  });
});
