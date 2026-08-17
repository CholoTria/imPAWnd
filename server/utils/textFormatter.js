/**
 * Shared Text Formatting Utility for imPAWnd
 * Capitalizes only the first character of entered text, preserving intended text casing.
 */

/**
 * Capitalizes the first character of a string without modifying the rest of the string.
 * Examples:
 *   "black and white" -> "Black and white"
 *   "stray dog"       -> "Stray dog"
 *   "injured"         -> "Injured"
 *
 * @param {string|null|undefined} str
 * @returns {string}
 */
function capitalizeFirst(str) {
  if (!str || typeof str !== 'string') return str || '';
  const trimmed = str.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Capitalizes a reason description while preserving any [Breed: ...] tags.
 * Examples:
 *   "[Breed: Aspin] stray dog in street" -> "[Breed: Aspin] Stray dog in street"
 *   "aggressive stray"                   -> "Aggressive stray"
 *
 * @param {string|null|undefined} reason
 * @returns {string}
 */
function formatCapitalizedReason(reason) {
  if (!reason || typeof reason !== 'string') return reason || '';
  const trimmed = reason.trim();
  if (!trimmed) return '';
  const breedMatch = trimmed.match(/^(\[Breed:\s*[^\]]+\])\s*(.*)$/i);
  if (breedMatch) {
    const prefix = breedMatch[1];
    const rest = breedMatch[2];
    return rest ? `${prefix} ${capitalizeFirst(rest)}` : prefix;
  }
  return capitalizeFirst(trimmed);
}

module.exports = {
  capitalizeFirst,
  formatCapitalizedReason,
};
