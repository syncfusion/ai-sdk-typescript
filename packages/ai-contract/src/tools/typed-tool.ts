import type { JsonValue } from "../canonical/json-value.js";
import type { ToolDeclaration, ToolExecutionOptions } from "./tool-declaration.js";

/**
 * One problem a Standard Schema validator found: a message and, when known, where in the input.
 *
 * @see {@link StandardSchemaResult}
 */
export interface StandardSchemaIssue {
  /**
   * What is wrong with the input.
   */
  readonly message: string;
  /**
   * Where in the input the problem is, as a list of keys. Absent when the problem concerns the
   * whole input.
   */
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
}

/**
 * What a Standard Schema validator returns: the value (after coercion and defaults), or the issues.
 *
 * @see {@link StandardSchemaIssue}
 * @see {@link StandardSchemaLike}
 * @see {@link TypedTool}
 */
export type StandardSchemaResult<T> =
  | { readonly value: T; readonly issues?: undefined }
  | { readonly issues: ReadonlyArray<StandardSchemaIssue> };

/**
 * The structural shape of a Standard Schema (standardschema.dev) validator (Zod 3.24+, Valibot,
 * ArkType and others).
 * It is declared here, so the SDK has no dependency on any validator library.
 *
 * @see {@link JsonValue}
 * @see {@link StandardSchemaResult}
 * @see {@link TypedToolDeclaration}
 */
export interface StandardSchemaLike<TOutput> {
  /**
   * The Standard Schema members of the validator.
   */
  readonly "~standard": {
    /**
     * The version of the Standard Schema spec. Always 1.
     */
    readonly version: 1;
    /**
     * The name of the validator library.
     */
    readonly vendor: string;
    /**
     * Checks a value.
     *
     * @param value The input to check.
     * @returns The value after coercion and defaults, or the issues found.
     */
    validate(value: JsonValue): StandardSchemaResult<TOutput> | Promise<StandardSchemaResult<TOutput>>;
    /**
     * Turns the validator into a JSON Schema. Absent when the validator cannot.
     */
    readonly jsonSchema?: {
      /**
       * Returns the JSON Schema of the input.
       *
       * @param options `target` names the JSON Schema draft to produce.
       * @returns The JSON Schema.
       */
      input(options?: { target?: string }): ToolDeclaration["inputSchema"];
    };
    /**
     * Type-only carrier of the output type. Not present at runtime.
     */
    readonly types?: {
      /**
       * The type the validator outputs.
       */
      readonly output: TOutput;
    };
  };
}

/**
 * A plain JSON Schema together with the TypeScript type of the input that it describes. Create it
 * with {@link jsonSchema}.
 *
 * @see {@link jsonSchema}
 * @see {@link JsonValue}
 * @see {@link TypedToolDeclaration}
 */
export interface JsonSchemaOf<T> {
  /**
   * The JSON Schema.
   */
  readonly jsonSchema: Record<string, JsonValue>;
  /**
   * Type-only carrier of the input type `T`. Never set at runtime.
   */
  readonly __type?: T;
}

/**
 * Marks a JSON Schema with the type of the input it describes, for a tool whose handler should get
 * a typed value.
 *
 * @param {Record<string, JsonValue>} schema The JSON Schema of the tool input.
 * @returns {JsonSchemaOf<T>} The marker to pass as `inputSchema`.
 * @example
 * ```ts
 * import { jsonSchema, tool } from "@syncfusion/ai-contract";
 *
 * const weather = tool({
 *   name: "get_weather",
 *   description: "Weather for a city.",
 *   inputSchema: jsonSchema<{ city: string }>({ type: "object",
 *     properties: { city: { type: "string" } }, required: ["city"] }),
 *   execute: ({ city }) => `Sunny in ${city}`,
 * });
 * console.log(await weather.handler({ city: "Rome" }));
 * ```
 * @see {@link JsonValue}
 * @see {@link JsonSchemaOf}
 * @see {@link StandardSchemaLike}
 */
export function jsonSchema<T>(schema: Record<string, JsonValue>): JsonSchemaOf<T> {
  return { jsonSchema: schema };
}

/**
 * The fields of a tool definition other than its name, input schema and `execute`.
 *
 * @see {@link ToolDeclaration}
 * @see {@link TypedToolDeclaration}
 * @see {@link PlainToolDeclaration}
 */
export type ToolFields = Omit<ToolDeclaration, "name" | "inputSchema">;

/**
 * The `name` member of a tool: required when the definition names it, absent when the tool's key in
 * a tool set names it.
 *
 * @see {@link TypedTool}
 */
export type ToolNameField<N extends string | undefined> = N extends string ? { name: N } : { name?: undefined };

/**
 * The `execute` function of a tool: it gets the typed input and the call's
 * {@link ToolExecutionOptions}.
 *
 * @see {@link ToolExecutionOptions}
 * @see {@link TypedToolDeclaration}
 * @see {@link PlainToolDeclaration}
 */
export type ToolExecute<TInput, TOutput> = (input: TInput, options: ToolExecutionOptions) => TOutput | Promise<TOutput>;

/**
 * What `tool()` takes when the input is described by a Standard Schema validator or a
 * {@link jsonSchema} marker.
 *
 * @see {@link ToolFields}
 * @see {@link tool}
 */
export type TypedToolDeclaration<TInput, TOutput, N extends string | undefined = string | undefined> = ToolFields & {
  /**
   * The unique tool name. Leave it out when the tool is a member of a tool set, where the key names
   * it.
   */
  name?: N;
  /**
   * Describes the tool input: a Standard Schema validator or a {@link jsonSchema} marker.
   */
  inputSchema: StandardSchemaLike<TInput> | JsonSchemaOf<TInput>;
  /**
   * Required when the validator cannot produce a JSON Schema itself.
   */
  jsonSchema?: Record<string, JsonValue>;
  /**
   * Runs the tool.
   */
  execute: ToolExecute<TInput, TOutput>;
};

/**
 * What `tool()` takes when the input is a plain JSON Schema, so `execute` gets the arguments as an
 * object.
 *
 * @see {@link ToolFields}
 * @see {@link tool}
 */
export type PlainToolDeclaration<TOutput, N extends string | undefined = string | undefined> = ToolFields & {
  /**
   * The unique tool name. Leave it out when the tool is a member of a tool set, where the key names
   * it.
   */
  name?: N;
  /**
   * A JSON Schema describing the tool's input.
   */
  inputSchema: ToolDeclaration["inputSchema"];
  /**
   * Runs the tool.
   */
  execute: ToolExecute<ToolDeclaration["inputSchema"], TOutput>;
};

/**
 * The input type of a typed tool's schema.
 *
 * @see {@link StandardSchemaLike}
 * @see {@link JsonSchemaOf}
 */
export type InferToolInput<S> = S extends StandardSchemaLike<infer T> ? T : S extends JsonSchemaOf<infer T> ? T : never;

/**
 * A tool made by `tool()`. Its `inputSchema` is plain JSON Schema, so everything downstream sees a
 * `ToolDeclaration`.
 *
 * @see {@link ToolDeclaration}
 * @see {@link ToolNameField}
 * @see {@link tool}
 */
export type TypedTool<TInput, TOutput, N extends string | undefined = string> = Omit<ToolDeclaration, "name"> &
  ToolNameField<N> & {
    /**
     * Runs the tool with the input, the abort signal and the call's options. `tool()` builds it
     * from `execute`.
     */
    handler: (input: TInput, signal?: AbortSignal, options?: ToolExecutionOptions) => TOutput | Promise<TOutput>;
    /**
     * Runs the validator. The runner calls it after the JSON Schema check and passes the returned
     * value to the handler.
     */
    validateInput?: (input: JsonValue) => Promise<StandardSchemaResult<JsonValue>>;
  };

/**
 * True when the value has a `~standard` member, as every Standard Schema validator does.
 *
 * @example
 * ```ts
 * import { isStandardSchema } from "@syncfusion/ai-contract";
 *
 * const schema = { "~standard": { version: 1, vendor: "demo", validate: (value) => ({ value }) } };
 * console.log(isStandardSchema(schema), isStandardSchema({})); // true false
 * ```
 *
 * @param value The value to test.
 * @returns `true` when the value is a Standard Schema validator.
 * @see {@link StandardSchemaLike}
 * @see {@link JsonValue}
 */
export function isStandardSchema(value: object): value is StandardSchemaLike<JsonValue> {
  return "~standard" in value;
}

/**
 * True when the value was made by {@link jsonSchema}.
 *
 * @param value The value to test.
 * @returns `true` when the value is a {@link jsonSchema} marker.
 * @see {@link JsonSchemaOf}
 * @see {@link JsonValue}
 */
export function isJsonSchemaOf(value: object): value is JsonSchemaOf<JsonValue> {
  return "jsonSchema" in value && typeof (value as JsonSchemaOf<JsonValue>).jsonSchema === "object";
}

/**
 * Turns a Standard Schema validator into a JSON Schema, the way `tool()` and `Output.object()` do.
 *
 * @example
 * ```ts
 * import { standardSchemaToJsonSchema } from "@syncfusion/ai-contract";
 *
 * // A schema from a library that follows Standard Schema, written by hand here.
 * const schema = {
 *   "~standard": {
 *     version: 1,
 *     vendor: "demo",
 *     validate: (value) => ({ value }),
 *     jsonSchema: { input: () => ({ type: "object" }) },
 *   },
 * };
 * console.log(standardSchemaToJsonSchema(schema)); // { type: 'object' }
 * ```
 *
 * @param schema The validator.
 * @returns The JSON Schema (draft 2020-12), or `undefined` when the validator cannot produce one.
 * @see {@link tool}
 * @see {@link StandardSchemaLike}
 */
export function standardSchemaToJsonSchema(schema: StandardSchemaLike<JsonValue>): ToolDeclaration["inputSchema"] | undefined {
  return schema["~standard"].jsonSchema?.input({ target: "draft-2020-12" });
}
