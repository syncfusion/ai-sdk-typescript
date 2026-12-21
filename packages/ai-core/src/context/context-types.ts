/** Types of the context engine: items, controls, identities and options. */
import type { ContextReport, ContextSourceKind, ControlToolProvider, RunMessageKind, ToolDeclaration } from "@syncfusion/ai-contract";

/**
 * How sensitive a context item is, which decides whether it can be sent to a model.
 *
 * @see {@link SfRunner}
 */
export type ContextSensitivityKind = "Public" | "Internal" | "MaskPii" | "ExcludeFromPrompt" | "ConfidentialLocalOnly";

/**
 * The field sensitivity.
 *
 * @see {@link SfRunner}
 */
export type FieldSensitivity = Record<string, "MaskPii" | "ExcludeFromPrompt" | string>;

/**
 * Something the engine may put in the prompt. `value` may be a provider function that is called per
 * run.
 *
 * @see {@link SfRunner}
 */
export interface ContextItem {
  /**
   * Unique identifier.
   */
  id: string;
  /**
   * Where the item comes from.
   */
  sourceKind: ContextSourceKind;
  /**
   * Display name, also used in the prompt.
   */
  name: string;
  /**
   * Short description, or null.
   */
  description?: string;
  /**
   * The item data, or null.
   */
  value?: unknown;
  /**
   * How sensitive the item is. Default: `ContextSensitivityKind.internal`.
   */
  sensitivity?: ContextSensitivityKind;
  /**
   * The field sensitivity.
   */
  fieldSensitivity?: FieldSensitivity;
  /**
   * Importance; higher values rank first. Defaults to 50.
   */
  priority?: number;
  /**
   * true when the user is working with this item now.
   */
  hasFocus?: boolean;
  /**
   * The last interacted seconds ago.
   */
  lastInteractedSecondsAgo?: number;
}

/**
 * The embedding client.
 *
 * @see {@link SfRunner}
 */
export type EmbeddingClient = (texts: string[]) => Promise<number[][]> | number[][];

/**
 * The options of agent context engine.
 *
 * @see {@link SfRunner}
 */
export interface AgentContextEngineOptions {
  /**
   * The default token budget.
   */
  defaultTokenBudget?: number;
  /**
   * The min inclusion score. Default: `150`.
   */
  minInclusionScore?: number;
  /**
   * The provider collection timeout, in milliseconds. Default: `250`.
   */
  providerCollectionTimeoutMs?: number;
  /**
   * The max eager control tools. Default: `15`.
   */
  maxEagerControlTools?: number;
  /**
   * The entity graph. Default: none.
   */
  entityGraph?: EntityGraph | null;
  /**
   * The callback for conversation compactor. Default: none.
   */
  conversationCompactor?: ((history: ConversationMessage[], tokenRoom: number) => Promise<ConversationMessage[]> | ConversationMessage[]) | null;
  /**
   * The embedding generator. Default: none.
   */
  embeddingGenerator?: EmbeddingClient | { embed: EmbeddingClient } | null;
}

/**
 * The conversation message.
 *
 * @see {@link SfRunner}
 */
export interface ConversationMessage {
  /**
   * The role.
   */
  role?: RunMessageKind;
  /**
   * The text.
   */
  text?: string;
  [key: string]: unknown;
}

/**
 * The entity fact.
 *
 * @see {@link SfRunner}
 */
export interface EntityFact {
  /**
   * The id of the entity.
   */
  entityId: string;
  /**
   * The id of the fact.
   */
  factId: string;
  /**
   * The fact key.
   */
  factKey: string;
  /**
   * The fact value.
   */
  factValue: unknown;
  /**
   * The confidence.
   */
  confidence?: number;
  /**
   * Whether unresolved conflict.
   */
  hasUnresolvedConflict?: boolean;
  /**
   * The source anchors.
   */
  sourceAnchors?: unknown[];
}

/**
 * The tenant identity.
 *
 * @see {@link SfRunner}
 */
export interface TenantIdentity {
  /**
   * The id of the tenant.
   */
  tenantId?: string;
  /**
   * The id of the user.
   */
  userId?: string;
  /**
   * The roles.
   */
  roles?: Set<string>;
  /**
   * The claims.
   */
  claims?: Record<string, unknown>;
}

/**
 * The entity graph.
 *
 * @see {@link SfRunner}
 */
export interface EntityGraph {
  /**
   * Gets the active entity facts.
   *
   * @param tenantId The id of the tenant.
   * @param entityId The id of the entity.
   * @param identity The identity.
   * @returns The active entity facts.
   */
  getActiveEntityFacts(tenantId: string, entityId: string, identity: TenantIdentity): Promise<EntityFact[] | undefined | null> | EntityFact[] | undefined | null;
}

/**
 * The options of resolve for run.
 *
 * @see {@link SfRunner}
 */
export interface ResolveForRunOptions {
  /**
   * The user prompt. Default: none.
   */
  userPrompt?: string;
  /**
   * The conversation history. Default: none.
   */
  conversationHistory?: ConversationMessage[] | null;
  /**
   * The ids of the pinned item. Default: none.
   */
  pinnedItemIds?: Iterable<string>;
  /**
   * The token budget override. Default: none.
   */
  tokenBudgetOverride?: number;
  /**
   * The id of the entity. Default: none.
   */
  entityId?: string | null;
  /**
   * The tenant identity. Default: none.
   */
  tenantIdentity?: TenantIdentity | null;
  /**
   * The declared tools. Default: none.
   */
  declaredTools?: DeclaredTool[] | null;
}

/**
 * A tool declaration, optionally wrapped as `{ declaration }`, as controls may supply either.
 *
 * @see {@link SfRunner}
 */
export type DeclaredTool = Partial<ToolDeclaration> & { declaration?: Partial<ToolDeclaration> };

/**
 * The resolved context.
 *
 * @see {@link SfRunner}
 */
export interface ResolvedContext {
  /**
   * The system context block.
   */
  systemContextBlock: string;
  /**
   * The context fingerprint.
   */
  contextFingerprint: string;
  /**
   * Whether requires local model.
   */
  requiresLocalModel: boolean;
  /**
   * The report.
   */
  report: ContextReport;
  /**
   * The compacted messages. Default: none.
   */
  compactedMessages?: ConversationMessage[];
  /**
   * The effective tool declarations. Default: none.
   */
  effectiveToolDeclarations?: DeclaredTool[];
}

/**
 * A control the engine can read context and tools from.
 *
 * @see {@link SfRunner}
 */
export type ContextControl = Partial<ControlToolProvider> & {
  controlId: string;
  controlType?: string;
  hasFocus?: boolean;
  fieldSensitivity?: FieldSensitivity;
  getContextSnapshot?: () => unknown;
  getTools?: () => DeclaredTool[];
};

/**
 * The options of register control.
 *
 * @see {@link SfRunner}
 */
export interface RegisterControlOptions {
  /**
   * Whether focus. Default: `false`.
   */
  hasFocus?: boolean;
  /**
   * The priority. Default: `50`.
   */
  priority?: number;
  /**
   * The field sensitivity. Default: `{}`.
   */
  fieldSensitivity?: FieldSensitivity;
}
