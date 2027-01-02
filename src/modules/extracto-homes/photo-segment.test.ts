// @vitest-environment node
import { describe, expect, it } from "vitest";
import { photoOwner, projectSegment } from "./photo-segment";

const code = "projects.invalid:nuevo-7";

describe("the code part of a photo's address", () => {
  it("carries a project's code there and back", () => {
    const segment = projectSegment(code)!;

    expect(segment).toMatch(/^p_[A-Za-z0-9_-]+$/);
    expect(photoOwner(segment)).toEqual({ kind: "project", code });
  });

  it("reads anything else as a home's code", () => {
    expect(photoOwner("abcdefghijklmnopqrstuvwx")).toEqual({
      kind: "home",
      code: "abcdefghijklmnopqrstuvwx",
    });
  });

  it.each([
    "p_",
    "p_!!!",
    `${projectSegment(code)}=`,
    `p_${Buffer.from("a b").toString("base64url")}`,
    "a".repeat(65),
    "a.b",
  ])("refuses %s", (segment) => {
    expect(photoOwner(segment)).toBeUndefined();
  });

  it("has no address for a code that is too long", () => {
    expect(projectSegment("a".repeat(151))).toBeUndefined();
  });
});
