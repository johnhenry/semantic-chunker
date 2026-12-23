import { test } from "node:test";
import assert from "node:assert";
import { registerHooks } from "node:module";

test("embed/ollama imports the browser-safe entry of ollama", async () => {
  // Answer the request locally; no Ollama server is needed.
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return Response.json({ embedding: [1, 2, 3] });
  };
  const requested = [];
  const hooks = registerHooks({
    resolve: (specifier, context, nextResolve) => {
      if (/^ollama(\/|$)/.test(specifier)) requested.push(specifier);
      return nextResolve(specifier, context);
    },
  });
  const { embed } = await import("../../embed/ollama.mjs");
  hooks.deregister();
  assert.deepStrictEqual(await embed("Pigs like mud."), [1, 2, 3]);
  assert.deepStrictEqual(urls, ["http://localhost:11434/api/embeddings"]);
  assert.deepStrictEqual(requested, ["ollama/browser"]);
});
