# Serve SVG Shares publicly as sandboxed images

Canvas gains an SVG Artifact kind whose Short link anyone can load without Mekari sign-in. It is the one exception to ADR-0016. SVG exists so a Visual can be embedded inline in a Bitbucket or GitHub comment, and those embeds are plain `<img>` fetches that can never carry a Canvas session or Publisher API token: a signed-in-only SVG would always render as a broken image.

The Short link serves the stored body raw as `image/svg+xml` to every request (image fetch, direct open, or curl), with `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store`, so Edit and Delete take effect immediately. This mirrors the personal Artifacts instance's sandboxed-image policy. Publish requires an `<svg>` root declaring the SVG namespace, and the cap is 500 KB as for other text Artifacts. The publish panel, the Skill package, and the Agent API response all warn that SVG Shares are public.

**Considered options:**

- *Keep SVG behind sign-in.* Rejected: inline embedding, the only reason for the kind, cannot work.
- *Public to image fetches but redirect direct browser opens to sign-in.* Rejected: it looks private while anyone with curl can read it.
- *A separate long-lived signed image URL, while the Short link stays behind sign-in.* Rejected for now: still public to anyone holding that URL, at the cost of signing, rotation, and new terms.
- *A per-Share visibility toggle.* Rejected for the same reason as in ADR-0016: Publishers forget it, and Viewers can't tell which links are protected.

**Consequences:**

- The Viewer gate now looks up the Share before authenticating. Unauthenticated requests for missing and non-SVG slugs still get today's identical response (a redirect to sign-in for browser page navigations, `401` otherwise), so an outsider learns only whether a slug is a live SVG Share.
- Whatever goes into an SVG is public. Agents generating Visuals from Mekari code must use invented values and no real identifiers or data.
- SVGs must be self-contained: script and external resources never load, while CSS and SMIL animations play.
