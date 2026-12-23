import cosineSimilarity from "./cosine-similarity.mjs";

/**
 * @typedef {import("../../types/types").Dropoff} Dropoff
 */

/**
 * Finds significant dropoffs by re-embedding the text of each segment with a
 * transformers.js feature-extraction model and flagging points where the
 * average cosine similarity across a sliding window falls below a threshold.
 *
 * Requires the optional peer dependency `@huggingface/transformers`, which is
 * imported lazily so the rest of the library works without it. Each dropoff
 * must carry the `text` of its segment (populated by the semantic chunker).
 *
 * @param {(Dropoff & { previousText?: string })[]} dropoffs - Dropoff objects
 *   with `index`, `dropoff`, and `text`. When the first one also carries
 *   `previousText` (the segment before it), the boundary between the first two
 *   segments is evaluated too.
 * @param {Object} [options] - Configuration options.
 * @param {string} [options.model="Xenova/all-MiniLM-L6-v2"] - Model ID to use for similarity scoring.
 * @param {number} [options.threshold=0.5] - Similarity threshold below which a dropoff is significant.
 * @param {number} [options.windowSize=2] - Size of the sliding window of adjacent segments (minimum 2).
 * @returns {Promise<number[]>} - Array of indices where significant semantic dropoffs occur.
 * @throws {Error} If any dropoff is missing `text`.
 */
const findSignificantDropoffsAgentic = async (
  dropoffs,
  { model = "Xenova/all-MiniLM-L6-v2", threshold = 0.5, windowSize = 2 } = {}
) => {
  const size = Math.max(2, windowSize);
  const texts = dropoffs.map((d) => {
    if (typeof d.text !== "string") {
      throw new Error(
        'The "Agentic" method requires each dropoff to include the segment text'
      );
    }
    return d.text;
  });
  // texts[i + offset] is the segment that starts at dropoffs[i].
  const first = dropoffs[0]?.previousText;
  const offset = typeof first === "string" ? 1 : 0;
  if (offset) texts.unshift(/** @type {string} */ (first));

  const { pipeline } = await import("@huggingface/transformers");
  const featureExtractor = await pipeline("feature-extraction", model);

  // Embed each segment once; tensors are mean-pooled into plain vectors.
  const embeddings = [];
  for (const text of texts) {
    const tensor = await featureExtractor(text, {
      pooling: "mean",
      normalize: true,
    });
    embeddings.push(Array.from(tensor.data));
  }

  const significantDropoffs = [];
  for (let i = 0; i <= texts.length - size; i++) {
    let similarity = 0;
    for (let j = i; j < i + size - 1; j++) {
      similarity += cosineSimilarity(embeddings[j], embeddings[j + 1]);
    }
    similarity /= size - 1; // Average similarity across the window

    if (similarity < threshold) {
      significantDropoffs.push(dropoffs[i + Math.floor(size / 2) - offset].index);
    }
  }

  return [...new Set(significantDropoffs)].sort((a, b) => a - b);
};

export { findSignificantDropoffsAgentic };
export default findSignificantDropoffsAgentic;
