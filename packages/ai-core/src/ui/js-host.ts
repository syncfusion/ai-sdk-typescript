import { schemaVersion } from "@syncfusion/ai-contract";
import type { RunRecord } from "@syncfusion/ai-contract";

/**
 * What a host passes with a prompt.
 *
 * @see {@link SfRunner}
 */
export interface JsHostContext {
  /**
   * The id. Default: none.
   */
  id?: string;
  /**
   * The id of the runner. Default: `"syncfusion-runner"`.
   */
  runnerId?: string;
  /**
   * The id of the thread. Default: none.
   */
  threadId?: string;
  /**
   * The scope. Default: none.
   */
  scope?: string;
}

/**
 * The input of a run: a text, or an object with a prompt.
 *
 * @see {@link SfRunner}
 */
export type JsHostInput = string | { prompt: string };

/**
 * A runner that streams the records of a run.
 *
 * @see {@link SfRunner}
 */
export interface JsHostRunner {
  /**
   * Runs.
   *
   * @param input The input.
   * @param context The context.
   * @returns The result.
   */
  run(input: JsHostInput, context?: JsHostContext): AsyncIterable<RunRecord>;
}

/**
 * A model that answers with one turn.
 *
 * @see {@link SfRunner}
 */
export interface JsHostModel {
  /**
   * Returns the complete.
   *
   * @param request The request.
   * @returns The complete.
   */
  complete(request: {
    messages: Array<{ role: "user"; text: string }>;
    tools: never[];
  }): Promise<{ text?: string; tokenCounts?: { input?: number; output?: number } }>;
}

/**
 * The options of a host that is backed by a model.
 *
 * @see {@link SfRunner}
 */
export interface JsHostModelOptions {
  /**
   * The model.
   */
  model: JsHostModel;
  /**
   * The callback for get now. Default: none.
   */
  now?: () => Date;
  /**
   * The id of the create. Default: none.
   */
  createId?: () => string;
}

function generateUuid() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// A plain JavaScript host consumes a shared runner or model directly and emits
// the same RunRecord shape defined by @syncfusion/ai-contract.
/**
 * Creates a host for plain JavaScript pages that have no UI framework, such as a script on a static
 * page.
 *
 * The host has one method, `run(input, context)`, which returns the finished run record. Give it a
 * runner
 * to use all of the runner's features. Give it only a model to get a simple one-turn run with a
 * single model call
 * and no tools.
 *
 * @param {object} [options]
 * @param {{ run: Function }} [options.runner] A runner, such as a `SfRunner`.
 * @param {{ complete: Function }} [options.model] A model, used when there is no runner.
 * @param {() => Date} [options.now] The clock, for tests.
 * @param {() => string} [options.newId] Creates run ids.
 * @returns {{run: (input: string | {prompt: string}, context?: object) => Promise<object>}} The
 * host.
 *
 * @example
 * ```js
 * import { createJsHost } from "@syncfusion/ai-ui-core";
 *
 * const host = createJsHost({ runner });
 * const record = await host.run("What is the status of order 1042?");
 * console.log(record.messages.at(-1).text);
 * ```
 *
 * @see {@link SfRunner}
 */
export function createJsHost(options: { runner: JsHostRunner }): { run(input: JsHostInput, context?: JsHostContext): Promise<RunRecord | undefined> };
/**
 * Creates the js host.
 *
 * @param options The options.
 * @returns The js host.
 *
 * @see {@link SfRunner}
 */
export function createJsHost(options: JsHostModelOptions): { run(input: JsHostInput, context?: JsHostContext): Promise<RunRecord> };
/**
 * Creates the js host.
 *
 * @param options The options.
 * @returns The js host.
 *
 */
export function createJsHost(options: { runner?: JsHostRunner } & Partial<JsHostModelOptions>): { run(input: JsHostInput, context?: JsHostContext): Promise<RunRecord | undefined> } {
  if (options.runner) {
    const runner = options.runner;
    return {
      async run(input: JsHostInput, context?: JsHostContext) {
        let last: RunRecord | undefined;
        for await (const run of runner.run(input, context)) last = run;
        return last;
      },
    };
  }
  const model = options.model as JsHostModel;
  const now = options.now ?? (() => new Date());
  const newId = options.createId ?? (() => generateUuid());
  return {
    async run(input: JsHostInput, context: JsHostContext = {}): Promise<RunRecord> {
      const turn = await model.complete({
        messages: [{ role: "user", text: typeof input === "string" ? input : input.prompt }],
        tools: [],
      });
      return {
        schemaVersion,
        id: context.id ?? newId(),
        runner: { id: context.runnerId ?? "syncfusion-runner", kind: "syncfusion-runner" },
        startedAt: now().toISOString(),
        status: "completed",
        ...(context.threadId ? { threadId: context.threadId } : {}),
        ...(context.scope ? { scope: context.scope } : {}),
        messages: [
          { role: "user" as const, text: typeof input === "string" ? input : input.prompt },
          ...(turn.text ? [{ role: "assistant" as const, text: turn.text }] : []),
        ],
        spans: [{ kind: "model", startOffset: 0, state: "ok", ...(turn.tokenCounts ? { tokenCounts: turn.tokenCounts } : {}) }],
      };
    },
  };
}
