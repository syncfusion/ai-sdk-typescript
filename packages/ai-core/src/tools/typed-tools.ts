import type { RunnerTool, RunnerToolInput, RunnerToolSetMember, RunnerTools } from "./tool-types.js";

/**
 * Turns the `tools` option into the list of tools the runner holds.
 *
 * An array keeps its order and each item needs a `name`. In a tool set (`{ [name]: tool }`) the key
 * is the name.
 *
 * @param tools The `tools` option, or `undefined` for none.
 * @returns The tools, each with a name.
 * @throws {TypeError} When an array item has no `name`, or a tool in a set has a `name` that
 * differs from its key.
 * @see {@link RunnerTools}
 * @see {@link RunnerTool}
 */
export function normalizeTools(tools: RunnerTools | undefined): RunnerTool[] {
  if (!tools) return [];
  // The cast is safe: the runner calls a handler only with the value that `validateInput` returned,
  // or with an input
  // that passed the JSON Schema check for a `jsonSchema<T>()` tool.
  if (Array.isArray(tools)) {
    return (tools as ReadonlyArray<RunnerToolInput>).map((item, index) => {
      if (!item.name) throw new TypeError(`The tool at index ${index} of the tools array has no name; give it a name or pass the tools as { name: tool }.`);
      return item as RunnerTool;
    });
  }
  return Object.entries(tools as { readonly [name: string]: RunnerToolSetMember }).map(([key, item]) => {
    if (item.name !== undefined && item.name !== key) {
      throw new TypeError(`The tool set key '${key}' differs from the tool's name '${item.name}'.`);
    }
    return { ...item, name: key } as RunnerTool;
  });
}
