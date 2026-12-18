import type { JsonValue } from "../canonical/json-value.js";

/**
 * The JSON Schema keywords {@link getRunRecordProblems} understands.
 *
 * @see {@link JsonValue}
 */
export interface JsonSchema {
  /**
   * The JSON Schema dialect the schema is written in.
   */
  $schema?: string;
  /**
   * The identifier of the schema.
   */
  $id?: string;
  /**
   * A reference to a definition, as `#/$defs/<name>`.
   */
  $ref?: string;
  /**
   * Named definitions that `$ref` points at.
   */
  $defs?: Record<string, JsonSchema>;
  /**
   * A short name for the schema.
   */
  title?: string;
  /**
   * What the schema describes.
   */
  description?: string;
  /**
   * The JSON type, or a list of types, the value must have.
   */
  type?: string | string[];
  /**
   * The values the value must equal one of.
   */
  enum?: JsonValue[];
  /**
   * The single value the value must equal.
   */
  const?: JsonValue;
  /**
   * The schemas of an object's known properties.
   */
  properties?: Record<string, JsonSchema>;
  /**
   * The property names an object must have.
   */
  required?: string[];
  /**
   * `false` forbids unknown properties; a schema checks their values. Unknown properties are
   * allowed when absent.
   */
  additionalProperties?: boolean | JsonSchema;
  /**
   * The schema every item of an array must match.
   */
  items?: JsonSchema;
  /**
   * The fewest items an array may have.
   */
  minItems?: number;
  /**
   * The most items an array may have.
   */
  maxItems?: number;
  /**
   * The fewest characters a string may have.
   */
  minLength?: number;
  /**
   * The most characters a string may have.
   */
  maxLength?: number;
  /**
   * The smallest value a number may have.
   */
  minimum?: number;
  /**
   * The largest value a number may have.
   */
  maximum?: number;
  /**
   * A regular expression a string must match.
   */
  pattern?: string;
  /**
   * Schemas the value must all match.
   */
  allOf?: JsonSchema[];
  /**
   * A condition; when the value matches it, `then` applies.
   */
  if?: JsonSchema;
  /**
   * The schema that applies when `if` matches.
   */
  then?: JsonSchema;
}
