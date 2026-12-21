/** Guesses the kind of a task from keywords. */
/**
 * Guesses the kind of task a conversation is about (coding, extraction, summarizing, support or
 * general),
 * using keywords, without calling a model.
 *
 * @example
 * ```js
 * RouteKeywordTaskHeuristic.classifyText("Please summarize this report");
 * // { taskType: "Summarisation", confidence: 0.55, source: "keywords" }
 * ```
 * @see {@link SfRunner}
 */
export class RouteKeywordTaskHeuristic {
  /**
   * The confidence reported when a keyword matches: `0.55`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly MATCH_CONFIDENCE = 0.55;
  /**
   * The confidence reported when nothing matches and the task is `General`: `0.30`.
   *
   * @type {number}
   * @see {@link SfRunner}
   */
  static readonly GENERAL_CONFIDENCE = 0.30;

  static #RULES: Array<[string, string[]]> = [
    [
      "Coding",
      [
        "```", "def ", "func ", "class ", "import ", "npm ", "git ", "stack trace",
        "compile", "compiler", "exception", "traceback", "fix this bug", "refactor", "unit test",
        "null pointer", "segfault", ".py", ".cs", ".js", ".ts", ".java", "()", "{}", "=>",
      ],
    ],
    [
      "Extraction",
      [
        "extract", "parse", "pull out", "list all", "find all", "return json",
        "as json", "structured", "fields", "key-value", "table of",
      ],
    ],
    [
      "Summarisation",
      [
        "summarise", "summarize", "summary", "tl;dr", "tldr", "condense",
        "shorten", "key points", "in a sentence", "abstract of",
      ],
    ],
    [
      "Support",
      [
        "how do i", "how to", "reset my", "cannot log in", "can't log in",
        "not working", "error message", "help me", "troubleshoot", "billing", "refund",
        "cancel my", "account", "password",
      ],
    ],
  ];

  /**
   * Classifies a conversation from its user and system messages.
   *
   * @param {Array<{role: string, text?: string, content?: string}>} [messages] The conversation.
   * @returns {{taskType: string, confidence: number, source: string}} The task type and how sure
   * the guess is.
   * @see {@link SfRunner}
   */
  static classify(messages: Array<{role: string, text?: string, content?: string}> = []) {
    const text = messages
      .filter((m) => m.role === "user" || m.role === "system")
      .map((m) => m.text ?? m.content ?? "")
      .filter((t) => t.length > 0)
      .join("\n");
    return RouteKeywordTaskHeuristic.classifyText(text);
  }

  /**
   * Classifies a text.
   *
   * @param {string} userAndSystemText The text to look at.
   * @returns {{taskType: "Coding" | "Extraction" | "Summarisation" | "Support" | "General",
   * confidence: number, source: "keywords"}}
   *   The first task type with a matching keyword, or `General`.
   * @see {@link SfRunner}
   */
  static classifyText(userAndSystemText: string) {
    const text = String(userAndSystemText ?? "");
    if (!text) {
      return { taskType: "General", confidence: RouteKeywordTaskHeuristic.GENERAL_CONFIDENCE, source: "keywords" };
    }
    const lower = text.toLowerCase();
    for (const [type, signals] of RouteKeywordTaskHeuristic.#RULES) {
      if (signals.some((sig) => lower.includes(sig.toLowerCase()))) {
        return { taskType: type, confidence: RouteKeywordTaskHeuristic.MATCH_CONFIDENCE, source: "keywords" };
      }
    }
    return { taskType: "General", confidence: RouteKeywordTaskHeuristic.GENERAL_CONFIDENCE, source: "keywords" };
  }

  /**
   * Builds a short prompt for a model-based classifier: the end of the last user message cut to a
   * limit, plus a line that says whether tools or JSON output are involved.
   *
   * @param {string} lastUserMessage The last user message.
   * @param {boolean} hasTools Whether the request uses tools.
   * @param {boolean} wantsJson Whether the request wants JSON.
   * @param {number} [maxChars=2000] The longest part of the message to keep.
   * @returns {string} The prompt for the classifier.
   * @see {@link SfRunner}
   * @internal
   */
  static truncateClassifierPrompt(lastUserMessage: string, hasTools: boolean, wantsJson: boolean, maxChars = 2000) {
    const raw = String(lastUserMessage ?? "");
    const truncated = raw.length > maxChars ? raw.slice(0, maxChars) : raw;
    return `${truncated}\n[has_tools=${hasTools ? "true" : "false"}; wants_json=${wantsJson ? "true" : "false"}]`;
  }

  /**
   * Keeps a model's answer to a set of allowed aliases.
   *
   * When a classifier proposes an alias that is not allowed, the result falls back to `cheap` (or
   * the
   * first allowed alias) so the router can never be steered to an unexpected model.
   *
   * @param {string} proposedAlias The alias the classifier proposed.
   * @param {string[]} [allowedAliases] The aliases that may be used. The default is `cheap`, `fast`
   * and `best`.
   * @returns {{selectedAlias: string, fallbackReason: string | null}} The alias to use, with
   * `out_of_set` as the reason when it was replaced.
   * @see {@link SfRunner}
   */
  static resolveAliasWithContainment(proposedAlias: string, allowedAliases = ["cheap", "fast", "best"]) {
    const list = Array.isArray(allowedAliases) && allowedAliases.length > 0 ? allowedAliases : ["cheap", "fast", "best"];
    const allowedSet = new Set(list.map((a) => String(a).toLowerCase()));
    const propLower = String(proposedAlias ?? "").trim().toLowerCase();
    if (propLower && allowedSet.has(propLower)) {
      return { selectedAlias: propLower, fallbackReason: null };
    }
    const fallback = allowedSet.has("cheap") ? "cheap" : [...allowedSet][0];
    return { selectedAlias: fallback, fallbackReason: "out_of_set" };
  }
}
