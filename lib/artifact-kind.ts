// `public` is per kind, never per Share: SVG is the single exception to Viewer sign-in (ADR-0017).
export const ARTIFACT_KIND = {
  html: {
    ext: ".html",
    contentType: "text/html; charset=utf-8",
    maxBytes: 500 * 1024,
    public: false,
  },
  md: {
    ext: ".md",
    contentType: "text/markdown; charset=utf-8",
    maxBytes: 500 * 1024,
    public: false,
  },
  svg: {
    ext: ".svg",
    contentType: "image/svg+xml; charset=utf-8",
    maxBytes: 500 * 1024,
    public: true,
  },
  trace: {
    ext: ".zip",
    contentType: "application/zip",
    maxBytes: 50 * 1024 * 1024,
    public: false,
  },
} as const;

export type ArtifactKind = keyof typeof ARTIFACT_KIND;
export type TextArtifactKind = Exclude<ArtifactKind, "trace">;

export const PUBLIC_SHARE_WARNING =
  "SVG Shares are public: anyone with the Short link can view them without Mekari sign-in.";

export function isArtifactKind(value: unknown): value is ArtifactKind {
  return typeof value === "string" && Object.hasOwn(ARTIFACT_KIND, value);
}

export function isTextArtifactKind(value: unknown): value is TextArtifactKind {
  return isArtifactKind(value) && value !== "trace";
}
