const MEKARI_SUFFIX = "@mekari.com";

export function isMekariEmail(email: string | undefined | null): boolean {
  return !!email && email.toLowerCase().endsWith(MEKARI_SUFFIX);
}

/**
 * Turns what was typed before the fixed `@mekari.com` into a full lowercased address, or
 * `null`. A pasted full `@mekari.com` address is accepted; any other `@` or whitespace isn't.
 */
export function mekariAddress(typed: string): string | null {
  let local = typed.trim().toLowerCase();
  if (local.endsWith(MEKARI_SUFFIX)) local = local.slice(0, -MEKARI_SUFFIX.length);
  if (!local || /[@\s]/.test(local)) return null;
  return `${local}${MEKARI_SUFFIX}`;
}
