import { describe, expect, it } from "vitest";
import { fitWithin, uploadErrorMessage, UPLOAD_MAX_SIDE, TOO_LARGE_MESSAGE } from "@/app/admin/_lib/imageUpload";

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
