import { describe, expect, it } from "vitest";
import { ARTIFACT_KIND } from "@/lib/artifact-kind";
import {
  detectTextArtifactKind,
  sniffTextArtifactKind,
  validateTextArtifact,
} from "@/lib/validate";

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const SVG = `<svg ${NS} viewBox="0 0 10 10"><circle r="1"/></svg>`;
const ILLUSTRATOR_SVG = [
  '<?xml version="1.0" encoding="utf-8"?>',
  "<!-- Generator: Adobe Illustrator 28.0.0 -->",
  '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [',
  '  <!ENTITY ns_graphs "http://ns.adobe.com/Graphs/1.0/">',
  "  <!-- an entity > comment -->",
  "]>",
  `<svg version="1.1" ${NS} xmlns:graph="&ns_graphs;"><rect/></svg>`,
].join("\n");
const HTML_WITH_INLINE_SVG = `<!doctype html><html><body><svg ${NS}></svg></body></html>`;

describe("validateTextArtifact svg", () => {
  it.each([
    ["a bare root", SVG],
    ["an XML prolog, comment, and Illustrator DOCTYPE subset", ILLUSTRATOR_SVG],
    ["a BOM and leading whitespace", `﻿ \n\t${SVG}`],
    ["an uppercase root", `<SVG ${NS}></SVG>`],
    ["a self-closing root", `<svg ${NS}/>`],
    ["a single-quoted namespace", "<svg xmlns='http://www.w3.org/2000/svg'></svg>"],
    ["a quoted > before the namespace", `<svg data-x="a>b" ${NS}></svg>`],
  ])("accepts %s", (_, body) => {
    expect(validateTextArtifact(body, "svg")).toBeNull();
  });

  it.each([
    ["plain text", "just some words"],
    ["empty", ""],
    ["a prefix-only root", `<svgfoo ${NS}></svgfoo>`],
    ["an HTML document containing inline svg", HTML_WITH_INLINE_SVG],
    ["an unterminated comment before the root", `<!-- never closed <svg ${NS}></svg>`],
    ["an unterminated root start tag", `<svg ${NS}`],
  ])("rejects %s", (_, body) => {
    expect(validateTextArtifact(body, "svg")).toBe("SVG Artifact must have an <svg root element");
  });

  it.each([
    ["no namespace", "<svg viewBox=\"0 0 1 1\"></svg>"],
    ["a prefixed namespace only", '<svg xmlns:svg="http://www.w3.org/2000/svg"></svg>'],
    ["the namespace inside another attribute", `<svg data-x='${NS}'></svg>`],
    ["the namespace on a child", `<svg><g ${NS}/></svg>`],
  ])("rejects a root with %s", (_, body) => {
    expect(validateTextArtifact(body, "svg")).toBe(
      'SVG Artifact root must declare xmlns="http://www.w3.org/2000/svg"'
    );
  });

  it("rejects over 500 KB", () => {
    const body = `<svg ${NS}>${" ".repeat(ARTIFACT_KIND.svg.maxBytes)}</svg>`;
    expect(validateTextArtifact(body, "svg")).toBe("Artifact exceeds 500 KB");
  });

  it("scans long non-SVG input in linear time", () => {
    const body = "<!-- -->".repeat(50_000) + "<!--";
    const start = performance.now();
    expect(validateTextArtifact(body, "svg")).not.toBeNull();
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("validateTextArtifact html and md", () => {
  it("keeps the existing messages", () => {
    expect(validateTextArtifact("hello", "html")).toBe("Artifact must contain <html or <!DOCTYPE");
    expect(validateTextArtifact("  \n", "md")).toBe("Markdown Artifact cannot be empty");
    expect(validateTextArtifact("<!doctype html>", "html")).toBeNull();
    expect(validateTextArtifact("# Notes", "md")).toBeNull();
  });
});

describe("detectTextArtifactKind", () => {
  it.each(["diagram.svg", "DIAGRAM.SVG"])("maps %s to svg", (filename) => {
    expect(detectTextArtifactKind("anything", filename)).toBe("svg");
  });

  it("sniffs an svg DOCTYPE as svg, not html", () => {
    expect(detectTextArtifactKind(ILLUSTRATOR_SVG)).toBe("svg");
  });

  it("keeps an HTML document with inline svg as html", () => {
    expect(detectTextArtifactKind(HTML_WITH_INLINE_SVG)).toBe("html");
  });

  it("falls back to md for markdown", () => {
    expect(detectTextArtifactKind("# Notes\n\n- one")).toBe("md");
  });
});

describe("sniffTextArtifactKind", () => {
  it("returns null without positive structural evidence", () => {
    expect(sniffTextArtifactKind("# Notes\n\n- one")).toBeNull();
    expect(sniffTextArtifactKind("plain text")).toBeNull();
  });

  it("recognizes svg and html roots", () => {
    expect(sniffTextArtifactKind(SVG)).toBe("svg");
    expect(sniffTextArtifactKind(HTML_WITH_INLINE_SVG)).toBe("html");
  });
});
