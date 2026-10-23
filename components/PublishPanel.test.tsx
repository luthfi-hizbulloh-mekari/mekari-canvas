import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import PublishPanel, { type EditTarget } from "@/components/PublishPanel";
import { PUBLIC_SHARE_WARNING } from "@/lib/artifact-kind";
import type { Draft } from "@/lib/draft";

const editTarget: EditTarget = {
  slug: "abc12345",
  kind: "md",
  title: "Existing Title",
};

function render(
  title: string,
  { draft = null, target = editTarget }: { draft?: Draft | null; target?: EditTarget | null } = {}
): string {
  return renderToStaticMarkup(
    <PublishPanel
      draft={draft}
      editTarget={target}
      title={title}
      busy={false}
      error=""
      onTitleChange={vi.fn()}
      onChooseArtifact={vi.fn()}
      onPublish={vi.fn()}
      onDiscard={vi.fn()}
    />
  );
}

describe("PublishPanel Edit state", () => {
  it("allows a save with no new Artifact", () => {
    const markup = render("Existing Title");

    expect(markup).toContain("Artifact unchanged");
    expect(markup).toMatch(/<button class="publish">save<\/button>/);
  });

  it("blocks a Title over 120 Unicode characters", () => {
    const markup = render("🧪".repeat(121));

    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain("Title must be 120 characters or fewer");
    expect(markup).toMatch(/<button class="publish" disabled="">save<\/button>/);
  });
});

describe("PublishPanel public Share warning", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

  it("warns for a new SVG draft", () => {
    const markup = render("", {
      draft: { kind: "svg", source: "diagram.svg", text: svg },
      target: null,
    });

    expect(markup).toContain(PUBLIC_SHARE_WARNING);
  });

  it("warns for an Edit of an SVG Share with no new Artifact", () => {
    expect(render("", { target: { slug: "abc12345", kind: "svg" } })).toContain(
      PUBLIC_SHARE_WARNING
    );
  });

  it("does not warn for an Edit of a Markdown Share", () => {
    expect(render("Existing Title")).not.toContain(PUBLIC_SHARE_WARNING);
  });
});
