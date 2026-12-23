/**
 * @typedef {import("../../types/types").Corpus} Corpus
 */

/**
 * Joins the text of corpus segments `[start, end)`. Separate segments are
 * joined with a space; a segment that continues the previous one (a hard
 * split from `split`) is appended directly, so no space lands inside a word.
 *
 * @param {Corpus} corpus
 * @param {number} start
 * @param {number} end
 * @param {Set<number>} [continuations] - Indices of segments that continue the one before.
 * @returns {string}
 */
const joinSegments = (corpus, start, end, continuations = new Set()) =>
  corpus
    .slice(start, end)
    .map(([text], i) =>
      i > 0 && !continuations.has(start + i) ? ` ${text}` : text
    )
    .join("");

/**
 * Index of the first segment of a chunk whose own segments begin at `start`,
 * once up to `overlap` preceding segments are prepended. Overlap segments are
 * dropped, earliest first, while `[from, end)` exceeds `maxChunkSize`.
 *
 * @param {Corpus} corpus
 * @param {number} start
 * @param {number} end
 * @param {Object} [options]
 * @param {number} [options.overlap=0]
 * @param {number} [options.maxChunkSize=0]
 * @param {Set<number>} [options.continuations]
 * @returns {number}
 */
export const overlapStart = (
  corpus,
  start,
  end,
  { overlap = 0, maxChunkSize = 0, continuations } = {}
) => {
  let from = start === 0 ? 0 : Math.max(0, start - overlap);
  while (
    maxChunkSize > 0 &&
    from < start &&
    joinSegments(corpus, from, end, continuations).length > maxChunkSize
  ) {
    from++;
  }
  return from;
};

export default joinSegments;
