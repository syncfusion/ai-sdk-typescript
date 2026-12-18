import type { JsonValue } from "../canonical/json-value.js";

/**
 * One node of the JSON Schema subset used for tool arguments and structured output. Keywords
 * outside this shape are unsupported.
 *
 * @see {@link JsonValue}
 * @see {@link ModelRequest}
 */
export interface SchemaNode {
  /**
   * The type.
   */
  type?: string | string[];
  /**
   * The properties.
   */
  properties?: Record<string, SchemaNode | boolean>;
  /**
   * The required.
   */
  required?: string[];
  /**
   * The additional properties.
   */
  additionalProperties?: boolean | SchemaNode;
  /**
   * The items.
   */
  items?: boolean | SchemaNode;
  /**
   * The prefix items.
   */
  prefixItems?: Array<SchemaNode | boolean>;
  /**
   * The enum.
   */
  enum?: JsonValue[];
  /**
   * The const.
   */
  const?: JsonValue;
  /**
   * The minimum.
   */
  minimum?: number;
  /**
   * The maximum.
   */
  maximum?: number;
  /**
   * The exclusive minimum.
   */
  exclusiveMinimum?: number;
  /**
   * The exclusive maximum.
   */
  exclusiveMaximum?: number;
  /**
   * The multiple of.
   */
  multipleOf?: number;
  /**
   * The min length.
   */
  minLength?: number;
  /**
   * The max length.
   */
  maxLength?: number;
  /**
   * The pattern.
   */
  pattern?: string;
  /**
   * The format.
   */
  format?: string;
  /**
   * The min items.
   */
  minItems?: number;
  /**
   * The max items.
   */
  maxItems?: number;
  /**
   * Whether unique items.
   */
  uniqueItems?: boolean;
  /**
   * The one of.
   */
  oneOf?: Array<SchemaNode | boolean>;
  /**
   * The any of.
   */
  anyOf?: Array<SchemaNode | boolean>;
  /**
   * The all of.
   */
  allOf?: Array<SchemaNode | boolean>;
  /**
   * The ref.
   */
  $ref?: string;
  /**
   * The defs.
   */
  $defs?: Record<string, SchemaNode | boolean>;
  /**
   * The description.
   */
  description?: string;
  /**
   * The title.
   */
  title?: string;
  /**
   * The examples.
   */
  examples?: JsonValue[];
  /**
   * The default.
   */
  default?: JsonValue;
  /**
   * Whether deprecated.
   */
  deprecated?: boolean;
  /**
   * The schema.
   */
  $schema?: string;
  /**
   * The id.
   */
  $id?: string;
  /**
   * The comment.
   */
  $comment?: string;
  /**
   * Whether nullable.
   */
  nullable?: boolean;
}
