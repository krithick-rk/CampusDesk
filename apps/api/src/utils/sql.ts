/**
 * Escapes SQLite LIKE wildcards ('\', '%', '_') for use with `LIKE ? ESCAPE '\'`.
 */
export function escapeLikePattern(term: string): string {
  const escaped = term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return `%${escaped}%`;
}

/**
 * Safely parses stored audit metadata_minimized JSON strings.
 */
export function parseMetadataJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}
