import type { SchemaNode } from "@syncfusion/ai-contract";

function withNull(node: SchemaNode): SchemaNode {
  if (node.enum) return node.enum.includes(null) ? node : { ...node, enum: [...node.enum, null] };
  if (node.anyOf) return node.anyOf.some((branch) => typeof branch === "object" && branch.type === "null") ? node : { ...node, anyOf: [...node.anyOf, { type: "null" }] };
  if (node.type === undefined) return { anyOf: [node, { type: "null" }] };
  const types = Array.isArray(node.type) ? node.type : [node.type];
  return types.includes("null") ? node : { ...node, type: [...types, "null"] };
}

/**
 * Turns a schema into the strict form of OpenAI structured outputs, on a copy: every object node
 * gets
 * `additionalProperties: false`, lists every property in `required`, and a property that was
 * optional becomes nullable.
 *
 * @example
 * ```ts
 * import { toStrictSchema } from "@syncfusion/ai-providers";
 *
 * const strict = toStrictSchema({
 *   type: "object",
 *   properties: { city: { type: "string" } },
 * });
 * console.log(JSON.stringify(strict));
 * // {"type":"object","properties":{"city":{"type":["string","null"]}},"required":["city"],
 * //  "additionalProperties":false}
 * ```
 *
 * @param {SchemaNode} schema The caller's schema. It is not changed.
 * @returns {SchemaNode} The strict schema.
 * @see {@link OpenAIProvider}
 */
export function toStrictSchema(schema: SchemaNode): SchemaNode {
  const out: SchemaNode = { ...schema };
  if (schema.properties) {
    const required = new Set(schema.required ?? []);
    const properties: Record<string, SchemaNode | boolean> = {};
    for (const [key, value] of Object.entries(schema.properties)) {
      if (typeof value === "boolean") {
        properties[key] = value;
        continue;
      }
      const strict = toStrictSchema(value);
      properties[key] = required.has(key) ? strict : withNull(strict);
    }
    out.properties = properties;
    out.required = Object.keys(properties);
    out.additionalProperties = false;
  } else if (schema.type === "object") {
    out.additionalProperties = false;
  }
  if (schema.items && typeof schema.items === "object") out.items = toStrictSchema(schema.items);
  if (schema.anyOf) out.anyOf = schema.anyOf.map((branch) => (typeof branch === "object" ? toStrictSchema(branch) : branch));
  return out;
}
