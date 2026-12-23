import { test } from "node:test";
import assert from "node:assert";
import { registerHooks } from "node:module";
import { semantic } from "../../index.mjs";
import mockEmbed from "../helpers/mock-embed.mjs";

// Stand-in for the optional peer dependency, so no model is downloaded.
const STUB = `export const pipeline = async () => async (text) => ({
  data: text.startsWith("Pigs") ? [1, 0] : [0, 1],
});`;

registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier === "@huggingface/transformers"
      ? {
          url: `data:text/javascript,${encodeURIComponent(STUB)}`,
          shortCircuit: true,
        }
      : nextResolve(specifier, context),
});

test("Agentic evaluates the boundary between the first two segments", async () => {
  const chunks = [];
  const chunker = semantic({ embed: mockEmbed, method: "Agentic" });
  for await (const [text] of chunker(
    "Pigs like mud. Rockets fly to space. Rockets burn fuel. Rockets land on ships."
  )) {
    chunks.push(text);
  }
  assert.deepStrictEqual(chunks, [
    "Pigs like mud.",
    "Rockets fly to space. Rockets burn fuel. Rockets land on ships.",
  ]);
});
