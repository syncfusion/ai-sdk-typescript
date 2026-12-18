/** Registers, scores and resolves the context of a run. */
import { computeCanonicalSha256 } from "@syncfusion/ai-contract";
import type { ContextAuditEntry, ContextAuditReasonKind, ContextSourceKind, ControlToolProvider } from "@syncfusion/ai-contract";
import type { AgentContextEngineOptions, ContextControl, ContextItem, ContextSensitivityKind, DeclaredTool, EntityGraph, RegisterControlOptions, ResolveForRunOptions, ResolvedContext } from "./context-types.js";
import { estimateTokens, extractWords, overlapScore, recencyBoost, vectorSimilarity } from "./context-text.js";
import { applySensitivity, maskLeaves } from "./context-masking.js";
import { defaultSlidingWindowCompactor } from "./sliding-window-compactor.js";

type AuditBase = Pick<ContextAuditEntry, "itemId" | "sourceKind" | "name">;

type PrecomputedItem =
  | { excludedItem: true; base: AuditBase }
  | {
      excludedItem: false;
      base: AuditBase;
      sensitivity: ContextSensitivityKind;
      value: unknown;
      maskedFields: string[];
      excludedFields: string[];
      excludedAudit: ContextAuditEntry | null;
      maskedAudit: ContextAuditEntry | null;
      maskedValueJson: string;
      tokens: number;
      itemWords: Set<string>;
    };

type ProviderFunction = () => unknown;

interface Candidate {
  item: ContextItem;
  sensitivity: ContextSensitivityKind;
  base: AuditBase;
  value: unknown;
  maskedValueJson: string;
  tokens: number;
  itemWords: Set<string>;
  score: number;
}

/**
 * @typedef {"Public"|"Internal"|"MaskPii"|"ExcludeFromPrompt"|"ConfidentialLocalOnly"}
 * ContextSensitivityKind
 * @typedef {"Control"|"Document"|"UserTenant"|"Tool"|"Conversation"} ContextSourceKind
 *
 * @typedef {object} ContextItem
 * @property {string} id
 * @property {ContextSourceKind} sourceKind
 * @property {string} name
 * @property {unknown} value a value, or a function returning one
 * @property {string} [description]
 * @property {number} [priority] 0..100, default 50
 * @property {ContextSensitivityKind} [sensitivity] default Internal
 * @property {Record<string, ContextSensitivityKind>} [fieldSensitivity] per-field sensitivity
 * inside an object value
 * @property {boolean} [hasFocus]
 * @property {number} [lastInteractedSecondsAgo]
 *
 * @typedef {object} ContextAuditEntry
 * @property {string} itemId
 * @property {ContextSourceKind} sourceKind
 * @property {string} name
 * @property {number} tokenCount
 * @property {string} reason
 * @property {number} [score]
 * @property {string[]} [maskedFields]
 *
 * @typedef {object} ContextResolutionReport
 * @property {number} tokenBudget
 * @property {number} totalTokensUsed
 * @property {boolean} requiresLocalModel
 * @property {string} contextFingerprint
 * @property {ContextAuditEntry[]} included
 * @property {ContextAuditEntry[]} trimmed
 * @property {ContextAuditEntry[]} masked
 *
 * @typedef {object} ResolvedAgentContext
 * @property {string} systemContextBlock
 * @property {string} contextFingerprint
 * @property {boolean} requiresLocalModel
 * @property {ContextResolutionReport} report
 *
 * @typedef {object} AgentContextEngineContract
 * @property {(item: ContextItem) => () => void} registerItem
 * @property {(options: {userPrompt: string, pinnedItemIds?: string[], tokenBudgetOverride?:
 * number}) => Promise<ResolvedAgentContext>} resolveForRun
 */

const SOURCE_ORDER: Record<ContextSourceKind, number> = { Control: 0, Document: 1, UserTenant: 2, Tool: 3, Conversation: 4 };

const PINNED_SCORE = 1000;

const FOCUS_SCORE = 500;

/**
 * Decides what the model gets to see for each run: which pieces of application state, documents and
 * conversation fit in the prompt, and which are hidden or left out.
 *
 * You register context items (or whole controls), and for each run the engine collects them, hides
 * sensitive values, ranks them against the user's prompt, and fits the best ones into a token
 * budget
 *. The engine is deterministic: the same items and prompt always give the same report
 * and
 * fingerprint, in both .NET and TypeScript. The fingerprint changes only when the model would see
 * different text, so it is safe to use in a cache key.
 *
 * @implements {AgentContextEngineContract}
 *
 * @example
 * ```js
 * import { ContextEngine } from "@syncfusion/ai-core/context";
 *
 * const engine = new ContextEngine({ defaultTokenBudget: 4096 });
 * engine.registerItem({
 *   id: "doc:policy",
 *   sourceKind: "Document",
 *   name: "Refund policy",
 *   value: "Refunds are available within 30 days.",
 * });
 * const { systemContextBlock,
 *   report } = await engine.resolveForRun({ userPrompt: "Can I get a refund?" });
 * ```
 *
 * @see {@link SfRunner}
 */
export class ContextEngine {
  /**
   * The compact conversation.
   *
   * @see {@link SfRunner}
   */
  readonly compactConversation: AgentContextEngineOptions["conversationCompactor"];
  /**
   * The token budget for a run that doesn't set its own. The default is 8192.
   *
   * @see {@link SfRunner}
   */
  readonly defaultTokenBudget: number;
  /**
   * Gets or sets the function that creates embeddings for semantic ranking, or null to rank by
   * words and priority only. The host can set it at any time.
   *
   * @see {@link SfRunner}
   */
  embeddingGenerator: AgentContextEngineOptions["embeddingGenerator"];
  /**
   * Gets or sets the store of entity facts, or null to skip entity facts. The host can set it at
   * any time.
   *
   * @see {@link SfRunner}
   */
  entityGraph: EntityGraph | null;
  /**
   * Gets or sets how many control tools are sent to the model right away. Tools beyond this limit
   * are deferred, except those of focused or pinned controls. The host can set it at any time.
   *
   * @see {@link SfRunner}
   */
  maxEagerControlTools: number;
  /**
   * The lowest score an item can have and still be included, unless it is pinned or focused. The
   * default is 150.
   *
   * @see {@link SfRunner}
   */
  readonly minInclusionScore: number;
  /**
   * The provider collection timeout, in milliseconds.
   *
   * @see {@link SfRunner}
   */
  readonly providerCollectionTimeoutMs: number;
  #items = new Map<string, ContextItem>();
  #precomputed = new Map<string, PrecomputedItem>();
  #controls = new Map<string, { control: ContextControl; hasFocus: boolean }>();

  /**
   * @param {object} [options]
   * @param {number} [options.defaultTokenBudget=8192] The token budget for the context of one run.
   * @param {number} [options.minInclusionScore=150] Items that rank below this score are left out
   * as low relevance.
   * @param {number} [options.providerCollectionTimeoutMs=250] How long to wait for an item that is
   * computed on demand.
   * @param {number} [options.maxEagerControlTools=15] The most control tools to load up front.
   * Beyond that,
   *   tools of controls that are not focused are marked `deferLoading`.
   * @param {object} [options.entityGraph] A source of known facts about an entity, with
   * `getActiveEntityFacts()`.
   * @param {(history: object[], budgetTokens: number) => object[] | Promise<object[]>}
   * [options.conversationCompactor]
   *   Shortens the conversation history to the remaining budget.
   * @param {Function | {embed: Function}} [options.embeddingGenerator] Turns texts into vectors, so
   * items can
   *   also be ranked by meaning and not only by shared words.
   * @see {@link SfRunner}
   */
  constructor(options: AgentContextEngineOptions = {}) {
    this.defaultTokenBudget = options.defaultTokenBudget ?? 8192;
    this.minInclusionScore = options.minInclusionScore ?? 150;
    this.providerCollectionTimeoutMs = options.providerCollectionTimeoutMs ?? 250;
    this.maxEagerControlTools = options.maxEagerControlTools ?? 15;
    this.entityGraph = options.entityGraph ?? null;
    this.compactConversation = options.conversationCompactor ?? null;
    this.embeddingGenerator = options.embeddingGenerator ?? null;
  }

  /**
   * An estimate of the tokens that the registered controls would add to a prompt.
   *
   * Only control items count. Values that are computed on demand (functions) are not included,
   * because
   * they are not evaluated until a run.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  get estimatedSelectionTokens() {
    let total = 0;
    for (const item of this.#items.values()) {
      if (item.sourceKind !== "Control") continue;
      const pre = this.#precomputed.get(item.id);
      if (pre) {
        // An item excluded by policy never reaches the prompt, so it adds no tokens.
        if (!pre.excludedItem) total += pre.tokens;
      } else if (item.value !== undefined && typeof item.value !== "function") {
        total += estimateTokens(JSON.stringify(item.value ?? null));
      }
    }
    return total;
  }

  /**
   * Suggests short follow-up prompts for a control, to show as chips in a chat UI.
   *
   * The suggestions depend on the control type: grids, spreadsheets, PDF or document viewers, and
   * Gantt or schedule controls each get their own. Any other control gets two generic ones. Each
   * suggestion names the control with an `@` mention.
   *
   * @param {{controlId?: string, controlType?: string}} snapshot The control's snapshot. PascalCase
   * keys are also accepted.
   * @returns {string[]} The suggested prompts.
   * @throws {TypeError} When `snapshot` is missing.
   * @see {@link SfRunner}
   * @internal
   */
  static getDynamicNudges(snapshot: Record<string, unknown> | null | undefined): string[] {
    if (!snapshot || typeof snapshot !== "object") {
      throw new TypeError("ControlContextSnapshot is required.");
    }
    const controlId = snapshot.controlId ?? snapshot.ControlId ?? "control";
    const typeLower = String(snapshot.controlType ?? snapshot.ControlType ?? "").toLowerCase();
    if (typeLower.includes("grid")) {
      return [
        `Summarize visible rows in @${controlId}`,
        `Detect anomalies in @${controlId}`,
        `Filter and group @${controlId}`,
      ];
    }
    if (typeLower.includes("spreadsheet")) {
      return [
        `Write variance formula in @${controlId}`,
        `Explain formula dependencies in @${controlId}`,
      ];
    }
    if (typeLower.includes("pdf") || typeLower.includes("document")) {
      return [
        `Extract key clauses with citations from @${controlId}`,
        `Propose PII redactions in @${controlId}`,
      ];
    }
    if (typeLower.includes("gantt") || typeLower.includes("schedule")) {
      return [
        `Analyze critical path in @${controlId}`,
        `Simulate delay impact in @${controlId}`,
      ];
    }
    if (typeLower.includes("kanban")) {
      return [
        `Summarize WIP bottlenecks in @${controlId}`,
        `Create Kanban cards from notes in @${controlId}`,
        `Triage and move cards in @${controlId}`,
      ];
    }
    return [`Inspect @${controlId}`, `Summarize selection in @${controlId}`];
  }

  /**
   * Registers a piece of context that the engine can put in the prompt.
   *
   * The item's sensitivity rules are applied now, when the value is fixed, so the masked text is
   * ready for every run. An item whose value is a function is evaluated on each run instead.
   *
   * @param {import("./context-types.js").ContextItem} item The item to register. Registering the
   * same `id`
   *   again replaces the earlier item.
   * @returns {() => void} A function that unregisters the item.
   * @see {@link SfRunner}
   */
  registerItem(item: ContextItem): () => void {
    this.#items.set(item.id, item);
    if (typeof item.value !== "function") {
      const sensitivity = item.sensitivity ?? "Internal";
      const base: AuditBase = { itemId: item.id, sourceKind: item.sourceKind, name: item.name };
      if (sensitivity === "ExcludeFromPrompt") {
        this.#precomputed.set(item.id, { excludedItem: true, base });
      } else {
        const { value, masked: maskedFields, excluded } = applySensitivity(item, item.value);
        const maskScalar = sensitivity === "MaskPii" && (typeof value === "string" || typeof value === "number");
        const finalValue = maskScalar ? maskLeaves(value) : value;
        const allMasked = maskScalar ? [...maskedFields, item.name] : maskedFields;
        const maskedValueJson = JSON.stringify(finalValue ?? null);
        const fieldNames = finalValue && typeof finalValue === "object" && !Array.isArray(finalValue) ? Object.keys(finalValue).join(" ") : "";
        const itemWords = extractWords(`${item.name} ${item.description ?? ""} ${fieldNames}`);
        this.#precomputed.set(item.id, {
          excludedItem: false,
          sensitivity,
          base,
          value: finalValue,
          maskedFields: allMasked,
          excludedFields: excluded,
          excludedAudit: excluded.length ? { ...base, tokenCount: 0, reason: "ExcludedByPolicy", maskedFields: excluded } : null,
          maskedAudit: allMasked.length ? { ...base, tokenCount: 0, reason: "MaskedPii", maskedFields: allMasked } : null,
          maskedValueJson,
          tokens: estimateTokens(maskedValueJson),
          itemWords,
        });
      }
    } else {
      this.#precomputed.delete(item.id);
    }
    return () => {
      this.#items.delete(item.id);
      this.#precomputed.delete(item.id);
    };
  }

  /**
   * Registers a UI control as a context item, with its current state as the value.
   *
   * The control's `getContextSnapshot()` is called on every run, so the model always sees its
   * latest
   * state. A control that has focus ranks higher.
   *
   * @param {{controlId: string, controlType?: string, hasFocus?: boolean, fieldSensitivity?:
   * Record<string, string>, getContextSnapshot?: () => unknown, getToolDeclarations?: () =>
   * object[], getTools?: () => object[]}} control
   *   The control or its tool provider.
   * @param {object} [options]
   * @param {boolean} [options.hasFocus] Whether the control currently has focus.
   * @param {number} [options.priority] The ranking priority. The default is 80 with focus and 50
   * without.
   * @param {Record<string, string>} [options.fieldSensitivity] Per-field sensitivity inside the
   * snapshot.
   * @returns {() => void} A function that unregisters the control.
   * @throws {TypeError} When the control has no `controlId`.
   * @see {@link SfRunner}
   */
  registerControl(control: ContextControl, options: RegisterControlOptions = {}): () => void {
    if (!control?.controlId) {
      throw new TypeError("ControlToolProvider requires a non-empty controlId.");
    }
    const hasFocus = Boolean(options.hasFocus ?? control.hasFocus ?? false);
    const priority = options.priority ?? (hasFocus ? 80 : 50);
    const fieldSensitivity = options.fieldSensitivity ?? control.fieldSensitivity ?? undefined;
    this.#controls.set(control.controlId, { control, hasFocus });
    const disposeItem = this.registerItem({
      id: `control:${control.controlId}`,
      sourceKind: "Control",
      name: control.controlId,
      priority,
      hasFocus,
      fieldSensitivity,
      value: () =>
        typeof control.getContextSnapshot === "function"
          ? control.getContextSnapshot()
          : { controlId: control.controlId, controlType: control.controlType ?? "Control" },
    });
    return () => {
      this.#controls.delete(control.controlId);
      disposeItem();
    };
  }

  /**
   * Returns the controls registered with this engine.
   *
   * @returns The registered controls, in order.
   * @see {@link SfRunner}
   */
  getRegisteredControls(): ContextControl[] {
    return [...this.#controls.values()].map((c) => c.control);
  }

  /**
   * Builds the context for one run: collects the items, applies privacy rules, ranks them, and fits
   * them into the token budget.
   *
   * The work happens in four steps. Collect gathers every item, waiting at most
   * `providerCollectionTimeoutMs` for items computed on demand. Mask hides or removes sensitive
   * values. Rank scores each item by priority, focus, recency, and how well it matches the prompt.
   * Fit Budget keeps the best items that fit. The result lists what was included, trimmed, and
   * masked,
   * so you can show or log why the model saw what it saw.
   *
   * @param {object} [options]
   * @param {string} [options.userPrompt] The user's message, used to rank the items.
   * @param {Array<{text?: string}> | null} [options.conversationHistory] The conversation so far.
   * When a
   *   `conversationCompactor` is set, it is shortened to fit the remaining budget.
   * @param {string[]} [options.pinnedItemIds] Items to always include, for example ones the user
   * mentioned with `@`.
   * @param {number} [options.tokenBudgetOverride] A budget for this run only. Default:
   * `defaultTokenBudget`.
   * @param {string | null} [options.entityId] An entity whose known facts are added from the entity
   * graph.
   * @param {object | null} [options.tenantIdentity] The tenant and user used to read the entity
   * graph.
   * @param {object[] | null} [options.declaredTools] The tools for this run. When there are more
   * than
   * `maxEagerControlTools`, tools of controls that are not focused or pinned are marked
   * `deferLoading`.
   * @returns {Promise<import("./context.js").ResolvedAgentContext & {compactedMessages?: object[],
   * effectiveToolDeclarations?: object[]}>}
   *   The text to add to the system prompt, a fingerprint of it, whether a local model is required,
   *   and a report.
   *
   * @example
   * ```js
   * const context = await engine.resolveForRun({ userPrompt: "Why did sales drop in Q3?" });
   * console.log(context.systemContextBlock);
   * console.log(context.report.trimmed);
   * ```
   * @see {@link SfRunner}
   */
  async resolveForRun({
    userPrompt,
    conversationHistory = null,
    pinnedItemIds = [],
    tokenBudgetOverride,
    entityId = null,
    tenantIdentity = null,
    declaredTools = null,
  }: ResolveForRunOptions = {}): Promise<ResolvedContext> {
    const budget = tokenBudgetOverride ?? this.defaultTokenBudget;
    const pinned = new Set(pinnedItemIds);
    const masked: ContextAuditEntry[] = [];
    const trimmed: ContextAuditEntry[] = [];
    let requiresLocalModel = false;

    const allItems: ContextItem[] = [...this.#items.values()];

    // Query Entity Context Graph when entityId is in scope.
    if (entityId && this.entityGraph && typeof this.entityGraph.getActiveEntityFacts === "function") {
      const identity = tenantIdentity ?? { tenantId: "default", userId: "system", roles: new Set(), claims: {} };
      const facts = await this.entityGraph.getActiveEntityFacts(identity.tenantId ?? "default", entityId, identity);
      for (const fact of [...(facts ?? [])].sort((a, b) => (a.factId < b.factId ? -1 : a.factId > b.factId ? 1 : 0))) {
        allItems.push({
          id: `entity:${fact.entityId}:${fact.factId}`,
          sourceKind: "UserTenant",
          name: `${fact.entityId}.${fact.factKey}`,
          priority: 200,
          value: {
            entityId: fact.entityId,
            factKey: fact.factKey,
            factValue: fact.factValue,
            confidence: fact.confidence,
            factConflict: Boolean(fact.hasUnresolvedConflict),
            sourceAnchors: fact.sourceAnchors ?? [],
          },
        });
      }
    }

    // Stage 1 (Collect) and Stage 2 (Mask).
    // Stage 1 (Collect) and Stage 2 (Mask).
    allItems.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const candidates: Candidate[] = [];
    for (const item of allItems) {
      const pre = this.#precomputed.get(item.id);
      if (pre) {
        if (pre.excludedItem) {
          masked.push({ ...pre.base, tokenCount: 0, reason: "ExcludedByPolicy", maskedFields: [item.name] });
          continue;
        }
        if (pre.excludedAudit) masked.push(pre.excludedAudit);
        if (pre.maskedAudit) masked.push(pre.maskedAudit);
        candidates.push({
          item,
          sensitivity: pre.sensitivity,
          base: pre.base,
          value: pre.value,
          maskedValueJson: pre.maskedValueJson,
          tokens: pre.tokens,
          itemWords: pre.itemWords,
          score: 0,
        });
        continue;
      }

      const sensitivity = item.sensitivity ?? "Internal";
      const base = { itemId: item.id, sourceKind: item.sourceKind, name: item.name };
      let raw;
      if (typeof item.value === "function") {
        let timerId = null;
        try {
          raw = await Promise.race([
            Promise.resolve().then(() => (item.value as ProviderFunction)()),
            new Promise((_, reject) => {
              timerId = setTimeout(() => reject(new Error("ProviderTimeout")), this.providerCollectionTimeoutMs);
            }),
          ]);
        } catch {
          trimmed.push({ ...base, tokenCount: 0, reason: "ProviderTimeout" });
          continue;
        } finally {
          if (timerId !== null) clearTimeout(timerId);
        }
      } else {
        raw = item.value;
      }

      if (sensitivity === "ExcludeFromPrompt") {
        masked.push({ ...base, tokenCount: 0, reason: "ExcludedByPolicy", maskedFields: [item.name] });
        continue;
      }
      const { value, masked: maskedFields, excluded } = applySensitivity(item, raw);
      const maskScalar = sensitivity === "MaskPii" && (typeof value === "string" || typeof value === "number");
      const finalValue = maskScalar ? maskLeaves(value) : value;
      if (excluded.length) masked.push({ ...base, tokenCount: 0, reason: "ExcludedByPolicy", maskedFields: excluded });
      if (maskScalar) maskedFields.push(item.name);
      if (maskedFields.length) masked.push({ ...base, tokenCount: 0, reason: "MaskedPii", maskedFields });
      const maskedValueJson = JSON.stringify(finalValue ?? null);
      const fieldNames = finalValue && typeof finalValue === "object" && !Array.isArray(finalValue) ? Object.keys(finalValue).join(" ") : "";
      const itemWords = extractWords(`${item.name} ${item.description ?? ""} ${fieldNames}`);
      candidates.push({ item, sensitivity, base, value: finalValue, maskedValueJson, tokens: estimateTokens(maskedValueJson), itemWords, score: 0 });
    }

    // Stage 3 (Rank). Pinned is 1000; otherwise base + focus + recency + max(lexicalOverlap,
    // semanticSimilarity), capped at 999.
    const promptWords = extractWords(userPrompt);
    let semanticVectors = null;
    const unpinnedCandidates = candidates.filter((c) => !pinned.has(c.item.id));
    if (this.embeddingGenerator && userPrompt && String(userPrompt).trim() && unpinnedCandidates.length > 0) {
      const textsToEmbed = [
        String(userPrompt),
        ...unpinnedCandidates.map((c) => `${c.item.name} ${c.item.description ?? ""} ${c.maskedValueJson}`),
      ];
      if (typeof this.embeddingGenerator === "function") {
        semanticVectors = await this.embeddingGenerator(textsToEmbed);
      } else if (typeof this.embeddingGenerator.embed === "function") {
        semanticVectors = await this.embeddingGenerator.embed(textsToEmbed);
      }
    }

    let unpinnedIdx = 0;
    for (const candidate of candidates) {
      const { item } = candidate;
      if (pinned.has(item.id)) {
        candidate.score = PINNED_SCORE;
        continue;
      }
      const lexicalBoost = overlapScore(promptWords, candidate.itemWords);
      let semanticBoost = 0;
      if (Array.isArray(semanticVectors) && semanticVectors.length > unpinnedIdx + 1) {
        const cos = vectorSimilarity(semanticVectors[0], semanticVectors[unpinnedIdx + 1]);
        if (cos > 0) {
          semanticBoost = Math.floor(200 * Math.max(0, Math.min(1, cos)));
        }
      }
      unpinnedIdx += 1;

      candidate.score = Math.min(
        999,
        (item.priority ?? 50) +
          (item.hasFocus ? FOCUS_SCORE : 0) +
          recencyBoost(item.lastInteractedSecondsAgo) +
          Math.max(lexicalBoost, semanticBoost),
      );
    }
    candidates.sort(
      (a, b) =>
        b.score - a.score ||
        SOURCE_ORDER[a.item.sourceKind] - SOURCE_ORDER[b.item.sourceKind] ||
        (a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0),
    );

    // Stage 4 (Fit Budget): pinned first (truncated to fit), then ranked.
    const included = [];
    let used = 0;
    const audit = (candidate: Candidate, reason: ContextAuditReasonKind, tokenCount = candidate.tokens): ContextAuditEntry => ({ ...candidate.base, tokenCount, reason, score: candidate.score });
    for (const candidate of candidates) {
      const { item, tokens } = candidate;
      if (candidate.score === PINNED_SCORE) {
        const room = Math.max(0, budget - used);
        const taken = Math.min(tokens, room);
        used += taken;
        included.push({ candidate, entry: audit(candidate, "PinnedMention", taken) });
      } else if (candidate.score < this.minInclusionScore) {
        trimmed.push(audit(candidate, "LowRelevance"));
      } else if (used + tokens <= budget) {
        used += tokens;
        included.push({ candidate, entry: audit(candidate, item.hasFocus ? "FocusedControl" : "RankedFit") });
      } else {
        trimmed.push(audit(candidate, "BudgetExceeded"));
      }
    }

    // Conversation compaction via reducer hook or default sliding-window budget fit
    let compactedMessages = conversationHistory;
    if (Array.isArray(conversationHistory) && conversationHistory.length > 0) {
      const remainingBudget = Math.max(0, budget - used);
      const beforeTokens = conversationHistory.reduce((acc, m) => acc + estimateTokens(m.text), 0);
      const compactor =
        typeof this.compactConversation === "function" ? this.compactConversation : defaultSlidingWindowCompactor;
      const reduced = await compactor(conversationHistory, remainingBudget);
      const afterTokens = reduced.reduce((acc, m) => acc + estimateTokens(m.text), 0);
      compactedMessages = reduced;
      if (afterTokens < beforeTokens) {
        trimmed.push({
          itemId: "conversation:history",
          sourceKind: "Conversation",
          name: "ConversationHistory",
          tokenCount: beforeTokens - afterTokens,
          reason: "CompactedHistory",
        });
      }
    }

    // MaxEagerControlTools deferral
    let effectiveToolDeclarations = null;
    if (Array.isArray(declaredTools) || this.#controls.size > 0) {
      const toolsToProcess =
        declaredTools ??
        [...this.#controls.values()].flatMap((c): DeclaredTool[] => {
          if (typeof c.control.getToolDeclarations === "function") return c.control.getToolDeclarations();
          if (typeof c.control.getTools === "function") return c.control.getTools();
          return [];
        });
      if (Array.isArray(toolsToProcess) && toolsToProcess.length > 0) {
        if (toolsToProcess.length > this.maxEagerControlTools) {
          const focusedControlIds = new Set(
            [...this.#controls.values()].filter((c) => c.hasFocus).map((c) => c.control.controlId),
          );
          for (const pId of pinned) {
            focusedControlIds.add(pId.startsWith("control:") ? pId.slice("control:".length) : pId);
          }
          effectiveToolDeclarations = toolsToProcess.map((t) => {
            const ctrlId = t.controlId ?? t.declaration?.controlId;
            if (ctrlId && !focusedControlIds.has(ctrlId)) {
              return { ...t, deferLoading: true };
            }
            return t;
          });
        } else {
          effectiveToolDeclarations = toolsToProcess;
        }
      }
    }

    // An included ConfidentialLocalOnly item forces the turn onto a local model, and is
    // recorded as such.
    for (const { candidate } of included) {
      if (candidate.sensitivity !== "ConfidentialLocalOnly") continue;
      requiresLocalModel = true;
      masked.push({ ...candidate.base, tokenCount: candidate.tokens, reason: "ConfidentialLocalOnly" });
    }

    const fingerprintItems = included.map(({ candidate }) => ({
      itemId: candidate.item.id,
      sourceKind: candidate.item.sourceKind,
      maskedValueJson: candidate.maskedValueJson,
    }));
    const contextFingerprint = computeCanonicalSha256(fingerprintItems);
    const report = {
      tokenBudget: budget,
      totalTokensUsed: used,
      requiresLocalModel,
      contextFingerprint,
      included: included.map(({ entry }) => entry),
      trimmed,
      masked,
    };
    const systemContextBlock = included
      .map(({ candidate }) => `[${candidate.item.sourceKind}:${candidate.item.name}] ${candidate.maskedValueJson}`)
      .join("\n");
    return {
      systemContextBlock,
      contextFingerprint,
      requiresLocalModel,
      report,
      ...(compactedMessages ? { compactedMessages } : {}),
      ...(effectiveToolDeclarations ? { effectiveToolDeclarations } : {}),
    };
  }
}
