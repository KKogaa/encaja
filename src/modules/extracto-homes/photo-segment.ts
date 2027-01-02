const projectPrefix = "p_";
const homeSegment = /^[A-Za-z0-9_-]{1,64}$/;
const projectCode = /^[\x21-\x7e]{1,150}$/;

export type PhotoOwner = { kind: "home" | "project"; code: string };

export function projectSegment(code: string): string | undefined {
  if (!projectCode.test(code)) return;
  return projectPrefix + Buffer.from(code).toString("base64url");
}

export function photoOwner(segment: string): PhotoOwner | undefined {
  if (!segment.startsWith(projectPrefix))
    return homeSegment.test(segment)
      ? { kind: "home", code: segment }
      : undefined;
  const encoded = segment.slice(projectPrefix.length);
  const code = Buffer.from(encoded, "base64url").toString();
  return projectSegment(code) === segment
    ? { kind: "project", code }
    : undefined;
}
