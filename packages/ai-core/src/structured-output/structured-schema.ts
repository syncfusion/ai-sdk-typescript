/** Schemas of structured output. */
import type { SchemaNode } from "../tools/tool-input-schema.js";

/**
 * The JSON Schema of a structured answer, as the recursive {@link SchemaNode}.
 *
 * @see {@link SchemaNode}
 */
export type StructuredOutputSchema = SchemaNode;
