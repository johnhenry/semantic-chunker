import cosineSimilarity from "./utility/cosine-similarity.mjs";
import findSignificantDropoffs from "./utility/dropoff-chooser.mjs";
import enforceChunkSize from "./utility/enforce-chunk-size.mjs";
import joinSegments, { overlapStart } from "./utility/join-segments.mjs";
import { splitter, segment } from "./utility/splitter.mjs";
import { nullEmbed } from "./utility/null-embed.mjs";

/**
 * @typedef {import("../types/types").Chunker} Chunker
 * @typedef {import("../types/types").Corpus} Corpus
 * @typedef {import("../types/types").Dropoff} Dropoff
 * @typedef {import("../types/types").EmbeddedChunk} EmbeddedChunk
 * @typedef {import("../types/types").EmbedFunction} EmbedFunction
 * @typedef {import("../types/types").DropoffMethod} DropoffMethod
 * @typedef {import("../types/types").MethodOptions} MethodOptions
 * @typedef {import("../types/types").SplitMode} SplitMode
 */

/**
 * Groups an embedded corpus into semantically similar chunks by detecting
 * significant dropoffs in cosine similarity between adjacent segments.
 *
 * @param {Corpus} corpus
 * @param {EmbedFunction} embed
 * @param {Object} [options]
 * @param {DropoffMethod} [options.method="SD"]
 * @param {MethodOptions} [options.methodOptions={}]
 * @param {number} [options.overlap=0] - Number of trailing segments from the previous chunk to prepend to the next (fewer if `maxChunkSize` leaves no room).
 * @param {number} [options.maxChunkSize=0] - Maximum chunk length in characters (0 disables).
 * @param {number} [options.minChunkSize=0] - Minimum chunk length in characters (0 disables).
 * @param {"char" | "word"} [options.hardSplit="char"] - How an oversized single segment is cut: "word" breaks at whitespace instead of mid-word.
 * @param {Set<number>} [options.continuations] - Indices of segments that continue the one before.
 * @returns {AsyncGenerator<EmbeddedChunk>}
 */
const createChunker = async function* (
  corpus,
  embed,
  {
    method = "SD",
    methodOptions = {},
    overlap = 0,
    maxChunkSize = 0,
    minChunkSize = 0,
    hardSplit = "char",
    continuations = new Set(),
  } = {}
) {
  if (corpus.length === 0) return;

  // Step 1: Analyze the entire corpus to find dropoffs in similarity
  /** @type {Dropoff[]} */
  const similarityDropoffs = [];
  for (let i = 1; i < corpus.length; i++) {
    const similarity = cosineSimilarity(corpus[i - 1][1], corpus[i][1]);
    similarityDropoffs.push({
      index: i,
      dropoff: 1 - similarity,
      text: corpus[i][0],
      // "Agentic" needs the first segment's text too.
      ...(i === 1 && { previousText: corpus[0][0] }),
    });
  }

  // Step 2: Determine chunk boundaries based on statistically significant dropoffs
  let chunkBoundaries = await findSignificantDropoffs(
    similarityDropoffs,
    method,
    methodOptions
  );
  if (maxChunkSize > 0 || minChunkSize > 0) {
    chunkBoundaries = enforceChunkSize(
      corpus,
      chunkBoundaries,
      similarityDropoffs,
      { maxChunkSize, minChunkSize, overlap, continuations }
    );
  }

  // Step 3: Yield semantically similar chunks
  let startIndex = 0;
  for (const endIndex of [...chunkBoundaries, corpus.length]) {
    const from = overlapStart(corpus, startIndex, endIndex, {
      overlap,
      maxChunkSize,
      continuations,
    });
    const chunkText = joinSegments(corpus, from, endIndex, continuations);
    if (maxChunkSize > 0 && chunkText.length > maxChunkSize) {
      // enforceChunkSize can only split at segment boundaries, so a chunk
      // made of a single (or otherwise unsplittable) segment can still
      // exceed maxChunkSize after Step 2. Fall back to hard character-level
      // splitting here so the limit is never silently exceeded — this is
      // automatic whenever maxChunkSize is set, not a separate opt-in.
      for (const slice of splitter(chunkText, maxChunkSize, hardSplit)) {
        const sliceEmbedding = await embed(slice);
        yield [slice, sliceEmbedding];
      }
    } else {
      const chunkEmbedding = await embed(chunkText);
      yield [chunkText, chunkEmbedding];
    }
    startIndex = endIndex;
  }
};

/**
 * Creates a semantic chunker: text is split into sentences, embedded, and
 * regrouped wherever the embedding similarity between neighbors drops
 * significantly (according to the chosen detection method).
 *
 * @param {Object} [options]
 * @param {EmbedFunction} [options.embed=nullEmbed]
 * @param {number} [options.split=0] - Maximum segment length in characters; longer segments are hard-split.
 * @param {SplitMode} [options.splitMode="sentence"] - How to segment the text before embedding.
 * @param {number} [options.zScoreThreshold=2] - Convenience threshold for the default "SD" method.
 * @param {DropoffMethod} [options.method="SD"] - Boundary detection method.
 * @param {MethodOptions} [options.methodOptions={}] - Options for the chosen method.
 * @param {number} [options.overlap=0] - Number of trailing segments from the previous chunk to prepend to the next (fewer if `maxChunkSize` leaves no room).
 * @param {number} [options.maxChunkSize=0] - Maximum chunk length in characters (0 disables).
 * @param {number} [options.minChunkSize=0] - Minimum chunk length in characters (0 disables).
 * @param {"char" | "word"} [options.hardSplit="char"] - How an oversized single segment is cut: "word" breaks at whitespace instead of mid-word.
 * @returns {Chunker}
 */
export const createSemanticChunker = ({
  embed = nullEmbed,
  split = 0,
  splitMode = "sentence",
  zScoreThreshold = 2,
  method = "SD",
  methodOptions = {},
  overlap = 0,
  maxChunkSize = 0,
  minChunkSize = 0,
  hardSplit = "char",
} = {}) => {
  const resolvedOptions =
    method === "SD" ? { zScoreThreshold, ...methodOptions } : methodOptions;
  return async function* (/** @type {string} */ text) {
    /** @type {Corpus} */
    const newCorpus = [];
    const continuations = new Set();
    // First Pass: Chunk into sentences (or paragraphs / markdown blocks),
    // remembering which `split` pieces continue the one before.
    for (const item of segment(text, splitMode)) {
      const pieces = split ? splitter(item, split, hardSplit) : [item];
      let continues = false;
      for (const piece of pieces) {
        if (continues) continuations.add(newCorpus.length);
        newCorpus.push([piece, await embed(piece)]);
        continues = true;
      }
    }
    // Second Pass: Chunk into semantically similar groups
    for await (const chunk of createChunker(newCorpus, embed, {
      method,
      methodOptions: resolvedOptions,
      overlap,
      maxChunkSize,
      minChunkSize,
      hardSplit,
      continuations,
    })) {
      yield chunk;
    }
  };
};

export default createSemanticChunker;
