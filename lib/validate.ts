import { ARTIFACT_KIND, type TextArtifactKind } from "@/lib/artifact-kind";

export const MAX_TITLE_LENGTH = 120;

export type TitleValidation =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

export function validateTitle(input: string): TitleValidation {
  const value = input.trim();
  if ([...value].length > MAX_TITLE_LENGTH) {
    return { ok: false, error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer` };
  }
  return { ok: true, value: value || null };
}

export function artifactBytes(body: string): number {
  return new TextEncoder().encode(body).byteLength;
}

function looksLikeHtml(body: string): boolean {
  const head = body.slice(0, 2048).toLowerCase();
  return head.includes("<html") || head.includes("<!doctype");
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

type SvgRoot = { declaresSvgNamespace: boolean };

function isXmlWhitespace(char: string | undefined): boolean {
  return char === " " || char === "\t" || char === "\n" || char === "\r";
}

function startsWithIgnoreCase(body: string, at: number, prefix: string): boolean {
  return body.slice(at, at + prefix.length).toLowerCase() === prefix;
}

// Returns the index just past `<!DOCTYPE …>`, tolerating quoted literals and an
// internal subset `[ … ]` whose declarations and comments contain `>`. -1 if unterminated.
function skipDoctype(body: string, at: number): number {
  let inSubset = false;
  let quote: string | null = null;
  for (let i = at + "<!doctype".length; i < body.length; i++) {
    const char = body[i];
    if (quote) {
      if (char === quote) quote = null;
    } else if (inSubset && body.startsWith("<!--", i)) {
      const end = body.indexOf("-->", i + 4);
      if (end === -1) return -1;
      i = end + 2;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "[") {
      inSubset = true;
    } else if (char === "]") {
      inSubset = false;
    } else if (char === ">" && !inSubset) {
      return i + 1;
    }
  }
  return -1;
}

// Index past the leading prolog item at `at`, `at` if there is none, -1 if it is unterminated.
function skipPrologItem(body: string, at: number): number {
  if (body.startsWith("<?", at)) {
    const end = body.indexOf("?>", at + 2);
    return end === -1 ? -1 : end + 2;
  }
  if (body.startsWith("<!--", at)) {
    const end = body.indexOf("-->", at + 4);
    return end === -1 ? -1 : end + 3;
  }
  if (startsWithIgnoreCase(body, at, "<!doctype")) {
    return skipDoctype(body, at);
  }
  return at;
}

// Scans attributes of the root start tag from `at` to its closing `>`. null if unterminated.
function scanSvgRootTag(body: string, at: number): SvgRoot | null {
  let declaresSvgNamespace = false;
  let i = at;
  while (i < body.length) {
    const char = body[i];
    if (char === ">") return { declaresSvgNamespace };
    if (isXmlWhitespace(char) || char === "/") {
      i++;
      continue;
    }

    const nameStart = i;
    while (i < body.length && !isXmlWhitespace(body[i]) && !"=/>".includes(body[i])) i++;
    const name = body.slice(nameStart, i);
    while (isXmlWhitespace(body[i])) i++;
    if (body[i] !== "=") continue;
    i++;
    while (isXmlWhitespace(body[i])) i++;

    const quote = body[i];
    if (quote !== '"' && quote !== "'") {
      // Unquoted values are not XML; they never count as the namespace declaration.
      while (i < body.length && !isXmlWhitespace(body[i]) && body[i] !== ">") i++;
      continue;
    }
    const end = body.indexOf(quote, i + 1);
    if (end === -1) return null;
    const value = body.slice(i + 1, end);
    i = end + 1;
    if (name === "xmlns" && value === SVG_NAMESPACE) declaresSvgNamespace = true;
  }
  return null;
}

// Linear scan (no backtracking regex): optional BOM, then whitespace, XML prolog,
// comments and DOCTYPE, then an `<svg` root start tag.
function findSvgRoot(body: string): SvgRoot | null {
  let i = body.startsWith("\uFEFF") ? 1 : 0;
  for (;;) {
    while (isXmlWhitespace(body[i])) i++;
    const next = skipPrologItem(body, i);
    if (next === -1) return null;
    if (next === i) break;
    i = next;
  }
  if (!startsWithIgnoreCase(body, i, "<svg")) return null;
  const after = body[i + 4];
  if (!isXmlWhitespace(after) && after !== "/" && after !== ">") return null;
  return scanSvgRootTag(body, i + 4);
}

const TEXT_ARTIFACT_RULES = {
  html: (body) => (looksLikeHtml(body) ? null : "Artifact must contain <html or <!DOCTYPE"),
  md: (body) => (body.trim().length > 0 ? null : "Markdown Artifact cannot be empty"),
  svg: (body) => {
    const root = findSvgRoot(body);
    if (!root) return "SVG Artifact must have an <svg root element";
    if (!root.declaresSvgNamespace) {
      return `SVG Artifact root must declare xmlns="${SVG_NAMESPACE}"`;
    }
    return null;
  },
} satisfies Record<TextArtifactKind, (body: string) => string | null>;

export function validateTextArtifact(body: string, kind: TextArtifactKind): string | null {
  if (artifactBytes(body) > ARTIFACT_KIND[kind].maxBytes) {
    return `Artifact exceeds ${ARTIFACT_KIND[kind].maxBytes / 1024} KB`;
  }
  return TEXT_ARTIFACT_RULES[kind](body);
}

// Kind from positive structural evidence only. The SVG root check runs first because
// looksLikeHtml matches any doctype, including `<!DOCTYPE svg …>`.
export function sniffTextArtifactKind(content: string): "html" | "svg" | null {
  if (findSvgRoot(content)) return "svg";
  if (looksLikeHtml(content)) return "html";
  return null;
}

export function detectTextArtifactKind(content: string, filename?: string): TextArtifactKind {
  const lowerName = filename?.toLowerCase() ?? "";
  if (lowerName.endsWith(".html") || lowerName.endsWith(".htm")) {
    return "html";
  }
  if (lowerName.endsWith(".md")) {
    return "md";
  }
  if (lowerName.endsWith(".svg")) {
    return "svg";
  }
  return sniffTextArtifactKind(content) ?? "md";
}
