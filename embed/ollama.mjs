/**
 * Embeds the given text using the Ollama library.
 * @param {string} text - The text to be embedded.
 * @returns {Promise<Array<number>>} - A promise that resolves to an array of numbers representing the embedding.
 */
// The "browser" entry has no Node built-ins and behaves the same for
// embeddings, so this adapter loads in Node, bundlers and browsers.
import { Ollama } from "ollama/browser";
const MODEL_NAME = "nomic-embed-text:latest";
const ollama = new Ollama({
  host: "http://localhost:11434",
});
export const embed = async (/** @type {string} */ prompt) => {
  const { embedding } = await ollama.embeddings({
    model: MODEL_NAME,
    prompt,
  });
  return embedding;
};

export default embed;
