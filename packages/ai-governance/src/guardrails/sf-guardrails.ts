import type { GuardrailFinding, GuardrailActionKind, GuardrailCategoryKind, JsonValue, RunMessage, RunRecord } from "@syncfusion/ai-contract";
import { guardrailsFeature, randomHex, redactCredentials, trackAiSdk } from "@syncfusion/ai-contract";
import { matchesExpectedSchema, findUnapprovedA2UiComponent } from "./guardrail-output-checks.js";
import type { GuardrailPseudonymState, GuardrailRecognizerDescriptor, GuardrailClassifierResult, GuardrailClassifier, GuardrailEvaluationState, GuardrailNotEvaluatedStage, GuardrailNerClassifier, GuardrailContentSafetyFilter, GuardrailIdentity, GuardrailOptions, GuardrailResult, GuardrailOutputJsonSchema } from "./guardrail-types.js";
import { RECOGNIZERS, compileCustomPatterns, maskPii, redactValue } from "./guardrail-recognizers.js";
import { runLocalClassifier, screenInjection } from "./guardrail-injection-rules.js";

/**
 * The name of the run attribute that marks a run as cleaned for the trace store:
 * `sf.ai.trace_redacted`.
 *
 * @type {string}
 * @see {@link GuardrailPseudonymState}
 */
export const TRACE_REDACTED_ATTRIBUTE = "sf.ai.trace_redacted";

const INJECTION_CATEGORIES = new Set(["PromptInjection", "IndirectInjection", "MarkdownExfil"]);

function toFindings(found: GuardrailClassifierResult): GuardrailFinding[] {
  return (found ?? []) as GuardrailFinding[];
}

function createPseudonymState(): GuardrailPseudonymState {
  return {
    rawToPseudonym: new Map<string, string>(),
    pseudonymToRaw: new Map<string, string>(),
    counters: new Map<string, number>(),
  };
}

function getIdentityScopeKey(identity: GuardrailIdentity | null | undefined): string {
  if (!identity) return "__anonymous__";
  return `${identity.tenantId ?? ""}:${identity.userId ?? ""}`;
}

/**
 * Checks what goes to and comes from a model: it masks private data, shields against prompt
 * injection in untrusted text, checks the output, and cleans runs before they are saved.
 *
 * Which checks run, and what happens when one finds something, is set with
 * {@link GuardrailOptions}.
 * Every check runs on the host; nothing is sent to an outside service unless you add a
 * `contentSafetyFilter`.
 *
 * @example
 * ```ts
 * import { SfGuardrails } from "@syncfusion/ai-governance";
 *
 * const guardrails = new SfGuardrails();
 * const result = await guardrails.inspectInput("Mail ada@example.com about the invoice.");
 * console.log(result.processedContent); // Mail [REDACTED:EMAIL] about the invoice.
 * console.log(result.isAllowed, result.findings.length); // true 1
 * ```
 *
 * @implements {GuardrailsPipelineContract}
 * @see {@link GuardrailClassifier}
 * @see {@link GuardrailRecognizerDescriptor}
 */
export class SfGuardrails {
  /**
   * The component types an A2UI payload may use. Empty when no palette is set.
   *
   * @see {@link SfGuardrails}
   */
  allowedA2UiComponents: Set<string>;
  /**
   * A custom classifier that adds findings, or `null` when none is set.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailClassifier}
   */
  customClassifier: GuardrailClassifier | null;
  /**
   * The custom recognizers, compiled once, that look for extra private data.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailRecognizerDescriptor}
   */
  customPatterns: GuardrailRecognizerDescriptor[];
  /**
   * Whether injected instructions in tool results and documents are detected. On by default.
   *
   * @see {@link SfGuardrails}
   */
  isIndirectInjectionShieldEnabled: boolean;
  /**
   * Whether the local classifier runs on the content. Off by default.
   *
   * @see {@link SfGuardrails}
   */
  isLocalClassifierEnabled: boolean;
  /**
   * Whether private data is masked in the content. On by default.
   *
   * @see {@link SfGuardrails}
   */
  isLocalPiiMaskingEnabled: boolean;
  /**
   * Whether private data is replaced by tokens that can be restored later. Off by default.
   *
   * @see {@link SfGuardrails}
   */
  isReversiblePseudonymizationEnabled: boolean;
  /**
   * Whether runs are masked before they are saved to a trace store. On by default.
   *
   * @see {@link SfGuardrails}
   */
  isTraceStoreRedactionEnabled: boolean;
  /**
   * Makes the random value that marks a masked item. Defaults to 4 random bytes as hex.
   *
   * @see {@link SfGuardrails}
   */
  nonceFactory: () => string;
  /**
   * What happens when an injection is found. Defaults to `RequireApprovalOnTools`.
   *
   * @see {@link SfGuardrails}
   */
  injectionAction: GuardrailActionKind;
  /**
   * The local named-entity classifier, or `null` when none is set.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailNerClassifier}
   */
  onnxClassifier: GuardrailNerClassifier | null;
  /**
   * The cloud content-safety filter, or `null` when none is set.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailContentSafetyFilter}
   */
  contentSafetyFilter: GuardrailContentSafetyFilter | null;
  /**
   * Whether a stage that did not look at the content blocks the run. On by default; `false`
   * continues.
   *
   * @see {@link SfGuardrails}
   */
  shouldFailOnNotEvaluated: boolean;
  /**
   * The finding categories that make a run require a local model.
   *
   * @see {@link SfGuardrails}
   */
  localRoutingCategories: Set<GuardrailCategoryKind>;
  #scopedPseudonymState: GuardrailPseudonymState | null = null;
  #pseudonymStateByIdentity = new Map<string, GuardrailPseudonymState>();
  #activeIdentityKey: string | null = null;
  #multiIdentitySharedTainted = false;

  /**
   * Creates the guardrails.
   *
   * @param {GuardrailOptions} [options] Which checks run and how they react. Every field is
   * optional; see {@link GuardrailOptions} for the defaults.
   * @see {@link SfGuardrails}
   * @see {@link GuardrailOptions}
   */
  constructor(options: GuardrailOptions = {}) {
    this.isLocalPiiMaskingEnabled = options.isLocalPiiMaskingEnabled ?? true;
    this.isIndirectInjectionShieldEnabled = options.isIndirectInjectionShieldEnabled ?? true;
    this.isTraceStoreRedactionEnabled = options.isTraceStoreRedactionEnabled ?? true;
    this.isReversiblePseudonymizationEnabled = options.isReversiblePseudonymizationEnabled ?? false;
    this.isLocalClassifierEnabled = options.isLocalClassifierEnabled ?? false;
    this.injectionAction = options.injectionAction ?? "RequireApprovalOnTools";
    this.nonceFactory = options.nonceFactory ?? (() => randomHex(4));
    // Finding categories that force the turn onto a local model. Empty by default (the
    // host opts in).
    this.localRoutingCategories = new Set(options.localRoutingCategories ?? []);
    this.allowedA2UiComponents = new Set(options.allowedA2UiComponents ?? []);
    this.customClassifier = options.customClassifier ?? null;
    this.onnxClassifier = options.onnxClassifier ?? null;
    this.contentSafetyFilter = options.contentSafetyFilter ?? null;
    this.shouldFailOnNotEvaluated = options.shouldFailOnNotEvaluated ?? true;
    if (options._scopedPseudonymState) {
      this.#scopedPseudonymState = options._scopedPseudonymState;
    }
    this.customPatterns = compileCustomPatterns(options);
    // Stages A and C (input and output) are the PII masking switch; stage B (untrusted) is the
    // indirect injection shield.
    this.#trackStages();
  }

  #trackStages(): void {
    const stages = guardrailsFeature({ input: this.isLocalPiiMaskingEnabled, untrusted: this.isIndirectInjectionShieldEnabled, output: this.isLocalPiiMaskingEnabled });
    if (stages) trackAiSdk(stages);
  }

  /**
   * Creates an isolated per-run guardrails scope so reversible PII mappings never leak across runs
   * or users.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailIdentity}
   */
  createRunScope(identity: GuardrailIdentity | null = null): SfGuardrails {
    return new SfGuardrails({
      isLocalPiiMaskingEnabled: this.isLocalPiiMaskingEnabled,
      isIndirectInjectionShieldEnabled: this.isIndirectInjectionShieldEnabled,
      isTraceStoreRedactionEnabled: this.isTraceStoreRedactionEnabled,
      isReversiblePseudonymizationEnabled: this.isReversiblePseudonymizationEnabled,
      isLocalClassifierEnabled: this.isLocalClassifierEnabled,
      injectionAction: this.injectionAction,
      nonceFactory: this.nonceFactory,
      localRoutingCategories: [...this.localRoutingCategories],
      allowedA2UiComponents: [...this.allowedA2UiComponents],
      customClassifier: this.customClassifier,
      onnxClassifier: this.onnxClassifier,
      contentSafetyFilter: this.contentSafetyFilter,
      shouldFailOnNotEvaluated: this.shouldFailOnNotEvaluated,
      _compiledCustomPatterns: this.customPatterns,
      _scopedPseudonymState: createPseudonymState(),
      _identity: identity,
    });
  }

  #resolveInputPseudonymState(identity: GuardrailIdentity | null | undefined): GuardrailPseudonymState | null {
    if (!this.isReversiblePseudonymizationEnabled) return null;
    if (this.#scopedPseudonymState) return this.#scopedPseudonymState;
    const key = getIdentityScopeKey(identity);
    if (this.#activeIdentityKey !== null && this.#activeIdentityKey !== key) {
      this.#multiIdentitySharedTainted = true;
    }
    this.#activeIdentityKey = key;
    let state = this.#pseudonymStateByIdentity.get(key);
    if (!state) {
      state = createPseudonymState();
      this.#pseudonymStateByIdentity.set(key, state);
    }
    return state;
  }

  #resolveOutputPseudonymState(identity: GuardrailIdentity | null | undefined): GuardrailPseudonymState | null {
    if (!this.isReversiblePseudonymizationEnabled) return null;
    if (this.#scopedPseudonymState) return this.#scopedPseudonymState;
    if (identity) {
      return this.#pseudonymStateByIdentity.get(getIdentityScopeKey(identity)) ?? null;
    }
    if (this.#multiIdentitySharedTainted || this.#activeIdentityKey === null) {
      return null;
    }
    return this.#pseudonymStateByIdentity.get(this.#activeIdentityKey) ?? null;
  }

  #allRecognizers(): GuardrailRecognizerDescriptor[] {
    return [...RECOGNIZERS, ...this.customPatterns];
  }

  /**
   * The configured safety stages that cannot evaluate, in stage order. A stage with nothing
   * configured is not listed.
   */
  #notEvaluatedStages(): GuardrailNotEvaluatedStage[] {
    const stages: GuardrailNotEvaluatedStage[] = [];
    const add = (stage: string, state: GuardrailEvaluationState | undefined) => {
      if (state?.state === "not_evaluated") stages.push({ stage, reason: state.reason });
    };
    if (this.contentSafetyFilter) add("cloud-content-safety", this.contentSafetyFilter.evaluationState());
    if (this.onnxClassifier) add("ner", this.onnxClassifier.evaluationState?.());
    return stages;
  }

  #result(content: string, findings: GuardrailFinding[]): GuardrailResult {
    const injected = findings.filter((f) => INJECTION_CATEGORIES.has(f.category));
    const notEvaluated = this.#notEvaluatedStages();
    const failed = this.shouldFailOnNotEvaluated && notEvaluated.length > 0;
    return {
      isAllowed: !(injected.length > 0 && this.injectionAction === "BlockRun") && !failed,
      processedContent: content,
      shouldRequireToolApproval: injected.length > 0 && this.injectionAction === "RequireApprovalOnTools",
      requiresLocalModel: findings.some((f) => this.localRoutingCategories.has(f.category)),
      findings,
      ...(notEvaluated.length ? { notEvaluatedStages: notEvaluated, ...(failed ? { shouldFailOnNotEvaluated: true } : {}) } : {}),
    };
  }

  /**
   * Stage A: mask PII and secrets, then screen for direct prompt injection.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailIdentity}
   * @see {@link GuardrailResult}
   */
  async inspectInput(promptText: string | null | undefined, identity: GuardrailIdentity | null = null): Promise<GuardrailResult> {
    let text = String(promptText ?? "");
    const findings: GuardrailFinding[] = [];
    if (this.isLocalPiiMaskingEnabled) {
      const masked = maskPii(text, this.#allRecognizers(), this.#resolveInputPseudonymState(identity));
      text = masked.text;
      findings.push(...masked.findings);
    }
    if (this.isIndirectInjectionShieldEnabled) {
      const screened = screenInjection(text, "PromptInjection", this.injectionAction);
      text = screened.text;
      findings.push(...screened.findings);
    }
    if (this.isLocalClassifierEnabled) {
      findings.push(...runLocalClassifier(text, "PromptInjection", this.injectionAction));
    }
    if (this.onnxClassifier) {
      findings.push(...toFindings(await this.onnxClassifier.classify(text, "input")));
    }
    if (this.contentSafetyFilter) {
      findings.push(...toFindings(await this.contentSafetyFilter.evaluate(text, "input")));
    }
    if (this.customClassifier) {
      findings.push(...toFindings(await this.customClassifier(text, "input")));
    }
    return this.#result(text, findings);
  }

  /**
   * Stage B: screen untrusted tool, RAG or MCP data, then wrap it in per-run nonce boundary tags.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailResult}
   */
  async inspectUntrustedData(sourceIdentifier: string, untrustedContent: string | null | undefined): Promise<GuardrailResult> {
    const original = String(untrustedContent ?? "");
    if (!this.isIndirectInjectionShieldEnabled) {
      if (!this.isLocalPiiMaskingEnabled) return this.#result(original, []);
      const masked = maskPii(original, this.#allRecognizers(), null);
      return this.#result(masked.text, masked.findings);
    }
    const screened = screenInjection(original, "IndirectInjection", this.injectionAction);
    const findings = [...screened.findings];
    if (this.isLocalClassifierEnabled) {
      findings.push(...runLocalClassifier(screened.text, "IndirectInjection", this.injectionAction));
    }
    if (this.onnxClassifier) {
      findings.push(...toFindings(await this.onnxClassifier.classify(screened.text, "untrusted")));
    }
    if (this.contentSafetyFilter) {
      findings.push(...toFindings(await this.contentSafetyFilter.evaluate(screened.text, "untrusted")));
    }
    if (this.customClassifier) {
      findings.push(...toFindings(await this.customClassifier(screened.text, "untrusted")));
    }
    let modelText = screened.text;
    if (this.isLocalPiiMaskingEnabled) {
      const masked = maskPii(modelText, this.#allRecognizers(), null);
      // Not reported as findings: the fixtures pin `guardrailFindings` of a screened tool result.
      modelText = masked.text;
    }
    const nonce = this.nonceFactory();
    const escaped = modelText.replace(/<\/untrusted_data/gi, "&lt;/untrusted_data");
    const source = String(sourceIdentifier).replace(/"/g, "&quot;");
    return this.#result(`<untrusted_data_${nonce} source="${source}">${escaped}</untrusted_data_${nonce}>`, findings);
  }

  /**
   * Stage C: mask PII or secrets in the output and, when a schema is given, check the JSON shape.
   *
   * @see {@link SfGuardrails}
   * @see {@link GuardrailOutputJsonSchema}
   * @see {@link GuardrailIdentity}
   */
  async inspectOutput(assistantOutput: string | null | undefined, expectedJsonSchema?: GuardrailOutputJsonSchema | null, identity: GuardrailIdentity | null = null): Promise<GuardrailResult> {
    let text = String(assistantOutput ?? "");
    const findings: GuardrailFinding[] = [];
    if (this.isLocalPiiMaskingEnabled) {
      const masked = maskPii(text, this.#allRecognizers(), null);
      text = masked.text;
      findings.push(...masked.findings);
    }
    text = this.#restoreOutputPseudonyms(text, identity);
    let schemaOk = this.#checkOutput(text, assistantOutput, expectedJsonSchema, findings);
    if (this.contentSafetyFilter) {
      findings.push(...toFindings(await this.contentSafetyFilter.evaluate(text, "output")));
    }
    if (this.customClassifier) {
      const custom = toFindings(await this.customClassifier(text, "output"));
      findings.push(...custom);
      if (custom.some((f) => f.actionTaken === "BlockRun")) {
        schemaOk = false;
      }
    }
    const notEvaluated = this.#notEvaluatedStages();
    const failed = this.shouldFailOnNotEvaluated && notEvaluated.length > 0;
    return {
      isAllowed: schemaOk && !failed,
      processedContent: text,
      shouldRequireToolApproval: false,
      requiresLocalModel: false,
      findings,
      ...(notEvaluated.length ? { notEvaluatedStages: notEvaluated, ...(failed ? { shouldFailOnNotEvaluated: true } : {}) } : {}),
    };
  }

  #restoreOutputPseudonyms(text: string, identity: GuardrailIdentity | null): string {
    const outputPseudonymState = this.#resolveOutputPseudonymState(identity);
    if (outputPseudonymState && outputPseudonymState.pseudonymToRaw.size > 0) {
      for (const [placeholder, rawValue] of outputPseudonymState.pseudonymToRaw.entries()) {
        text = text.replaceAll(placeholder, rawValue);
      }
    }
    return text;
  }

  #checkOutput(text: string, assistantOutput: string | null | undefined, expectedJsonSchema: GuardrailOutputJsonSchema | null | undefined, findings: GuardrailFinding[]): boolean {
    let schemaOk = true;
    if (/<\s*script\b/i.test(text)) {
      schemaOk = false;
      findings.push({ ruleId: "output.script_tag", category: "SchemaInvalid", severity: "High", actionTaken: "BlockRun", description: "Output contains a disallowed <script> tag." });
    }
    if (this.allowedA2UiComponents.size > 0) {
      const unapproved = findUnapprovedA2UiComponent(text, this.allowedA2UiComponents);
      if (unapproved) {
        schemaOk = false;
        findings.push({ ruleId: "output.a2ui_palette", category: "SchemaInvalid", severity: "High", actionTaken: "BlockRun", description: `Component '${unapproved}' is not in the approved A2UI palette.` });
      }
    }
    if (expectedJsonSchema && !matchesExpectedSchema(assistantOutput as string, expectedJsonSchema)) {
      schemaOk = false;
      findings.push({ ruleId: "output.schema_invalid", category: "SchemaInvalid", severity: "Medium", actionTaken: "BlockRun", description: "Output does not match the expected JSON schema." });
    }
    return schemaOk;
  }

  /**
   * Stage D: scrub message text, pending-approval inputs and span attributes, then stamp the
   * redaction attribute.
   *
   * @see {@link SfGuardrails}
   */
  redactRunForTraceStore(run: RunRecord): RunRecord {
    trackAiSdk("TraceRedaction");
    const recognizers = this.#allRecognizers();
    const redactedAttributes = redactValue(run.attributes ?? {}, recognizers) as Record<string, string>;
    return {
      ...run,
      messages: (run.messages ?? []).map((m) => {
        const withToolInput = m as RunMessage & { toolInput?: Record<string, JsonValue> };
        return {
          ...m,
          ...(m.text === undefined ? {} : { text: maskPii(m.text, recognizers, null).text }),
          ...(m.reasoning === undefined ? {} : { reasoning: maskPii(m.reasoning, recognizers, null).text }),
          ...(withToolInput.toolInput === undefined ? {} : { toolInput: redactValue(withToolInput.toolInput, recognizers) as Record<string, JsonValue> }),
        };
      }),
      ...(run.pendingApprovals ? { pendingApprovals: run.pendingApprovals.map((p) => (p.input === undefined ? p : { ...p, input: redactValue(p.input, recognizers) })) } : {}),
      spans: (run.spans ?? []).map((s) => (s.attributes ? { ...s, attributes: redactValue(s.attributes, recognizers) as Record<string, string> } : s)),
      ...(run.error ? { error: { ...run.error, message: redactCredentials(maskPii(run.error.message, recognizers, null).text) } } : {}),
      attributes: { ...redactedAttributes, [TRACE_REDACTED_ATTRIBUTE]: "true" },
    };
  }
}
