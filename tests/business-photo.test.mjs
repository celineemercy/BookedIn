import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPhotoSignature, isBusinessPhoto, PHOTO_MAX_BYTES } from "../lib/business-photo.ts";

test("photo upload accepts the advertised limit and supported types", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.equal(isBusinessPhoto(PHOTO_MAX_BYTES, type), true);
    assert.equal(isBusinessPhoto(PHOTO_MAX_BYTES + 1, type), false);
  }
  assert.equal(isBusinessPhoto(0, "image/jpeg"), false);
  assert.equal(isBusinessPhoto(50, "image/svg+xml"), false);
});

test("photo finalization checks the file header against the declared type", async () => {
  const png = new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])]);
  const jpeg = new Blob([Uint8Array.from([255, 216, 255])]);
  const webp = new Blob(["RIFF\0\0\0\0WEBP"]);
  assert.equal(await hasPhotoSignature(png, "image/png"), true);
  assert.equal(await hasPhotoSignature(jpeg, "image/jpeg"), true);
  assert.equal(await hasPhotoSignature(webp, "image/webp"), true);
  assert.equal(await hasPhotoSignature(png, "image/jpeg"), false);
  assert.equal(await hasPhotoSignature(new Blob(["<html>"]), "image/webp"), false);
});
