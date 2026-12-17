/** Hashes a view model state so a stale decision can be spotted. */
/**
 * The change review state hash: `sha256:` plus the lowercase hex SHA-256 of the exact UTF-8 text.
 * No normalization, so NFC/NFD and LF/CRLF hash differently. Vectors:
 * contract/schema/state-hash-vectors.json.
 * Returns null when Web Crypto is missing (it exists only in secure contexts). Nothing is stamped
 * then, so
 * conflict detection is off and the review still works.
 *
 * @internal
 */
export async function stateHash(text: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return `sha256:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// ============================================================================
// A2UI v0.9 Surface View-Model, Palette Enforcement & C1/C2 Bridge
// ============================================================================
