import { TOOL_REVERSIBILITY_KINDS } from "./tool-declaration.js";
import { isJsonSchemaOf, isStandardSchema, standardSchemaToJsonSchema } from "./typed-tool.js";
import type { JsonValue } from "../canonical/json-value.js";
import type { ToolDeclaration, ToolExecutionOptions } from "./tool-declaration.js";
import type { PlainToolDeclaration, ToolFields, TypedTool, TypedToolDeclaration } from "./typed-tool.js";

/**
 * The arguments a model passes to a tool: an object keyed by argument name.
 *
 * @see {@link tool}
 */
export type ToolArgs = Record<string, unknown>;

/**
 * What a tool handler returns; the runner records it as the tool message.
 *
 * @see {@link JsonValue}
 */
export type ToolResult = string | JsonValue | Error | null | undefined | Promise<string | JsonValue | Error | null | undefined>;

/**
 * Declares a tool that an agent can call.
 *
 * A contract tool is one object: a name, a description the model reads to decide when to call
 * it, a schema for its input, and an `execute` function that does the work. The input is typed
 * from a Standard Schema validator or from {@link jsonSchema}. This helper checks that the
 * required parts are present, so mistakes surface when the tool is declared and not in the middle
 * of a run. The name may be left out for a tool that is a member of a tool set, where its key
 * names it.
 *
 * @param {object} definition The tool's definition.
 * @param {string} [definition.name] The unique tool name the model uses to call it.
 * @param {string} definition.description What the tool does, written for the model.
 * @param {object} definition.inputSchema A JSON Schema, a Standard Schema validator or a
 * {@link jsonSchema} marker describing the input.
 * @param {Function} definition.execute Runs the tool with the typed input and a
 * `ToolExecutionOptions` object.
 * @param {"compensatable" | "irreversible-external"} [definition.toolReversibility] Whether the
 *   tool's effects can be undone. Leave it out for tools with no side effects.
 * @returns {object} The definition with a `handler` that runs `execute`.
 * @throws {TypeError} When `description` or `inputSchema` is missing, when `execute` is not a
 *   function or a second argument is given, or when `toolReversibility` is not one of
 *   {@link TOOL_REVERSIBILITY_KINDS}.
 *
 * @example
 * ```js
 * import { tool } from "@syncfusion/ai-contract";
 *
 * const lookupOrder = tool({
 *   name: "lookup_order",
 *   description: "Finds an order by its number.",
 *   inputSchema: { type: "object", properties: { orderId: { type: "string" } },
 *     required: ["orderId"] },
 *   execute: async ({ orderId }) => ({ orderId, status: "shipped" }),
 * });
 * ```
 *
 * @see {@link TOOL_REVERSIBILITY_KINDS}
 */
export function tool<TInput, TOutput, N extends string | undefined = undefined>(
  definition: TypedToolDeclaration<TInput, TOutput, N>,
): TypedTool<TInput, TOutput, N>;
/**
 * Declares a tool whose input is a plain JSON Schema, so `execute` receives the arguments as an
 * object.
 *
 * @param definition The tool's definition.
 * @returns The definition with a `handler` that runs `execute`.
 * @throws {TypeError} When `description` or `inputSchema` is missing, `execute` is not a function,
 * or `toolReversibility` is unsupported.
 * @see {@link PlainToolDeclaration}
 * @see {@link TypedTool}
 * @see {@link ModelMessage}
 */
export function tool<TOutput, N extends string | undefined = undefined>(
  definition: PlainToolDeclaration<TOutput, N>,
): TypedTool<ToolArgs, TOutput, N>;
export function tool(
  definition: ToolFields & {
    name?: string;
    inputSchema: object;
    jsonSchema?: Record<string, JsonValue>;
    execute: (input: never, options: ToolExecutionOptions) => ToolResult;
  },
  ...extra: ReadonlyArray<never>
): TypedTool<never, ToolResult, string | undefined> {
  type Loose = TypedTool<never, ToolResult, string | undefined>;
  const usage = "tool() takes one object { name, description, inputSchema, execute }";
  if (extra.length > 0 || typeof definition?.execute !== "function") throw new TypeError(usage);
  if (!definition.description || !definition.inputSchema) {
    throw new TypeError("A contract tool requires a description and an input schema.");
  }
  if (
    definition.toolReversibility !== undefined &&
    !TOOL_REVERSIBILITY_KINDS.includes(definition.toolReversibility)
  ) {
    throw new TypeError(`Unsupported toolReversibility: ${definition.toolReversibility}`);
  }
  const { execute, jsonSchema: explicit, inputSchema: schema, ...rest } = definition;
  const run = execute as (input: JsonValue, options: ToolExecutionOptions) => ToolResult;
  const handler = (input: never, signal?: AbortSignal, options?: ToolExecutionOptions) => {
    const abortSignal = signal ?? options?.abortSignal;
    return run(input as JsonValue, {
      toolCallId: "",
      toolName: definition.name ?? "",
      runId: "",
      messages: [],
      ...options,
      ...(abortSignal ? { abortSignal } : {}),
    });
  };
  if (isStandardSchema(schema)) {
    const standard = schema["~standard"];
    const emitted = explicit ?? standardSchemaToJsonSchema(schema);
    if (!emitted) {
      throw new TypeError(`Tool '${definition.name ?? ""}' uses a validator that cannot produce a JSON Schema. Pass the schema as 'jsonSchema'.`);
    }
    return { ...rest, inputSchema: emitted, handler, validateInput: async (input) => standard.validate(input) } as Loose;
  }
  if (isJsonSchemaOf(schema)) return { ...rest, inputSchema: schema.jsonSchema, handler } as Loose;
  return { ...rest, inputSchema: schema as ToolDeclaration["inputSchema"], handler } as Loose;
}
