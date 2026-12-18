import { trackAiSdk } from "@syncfusion/ai-contract";
import { EVAL_PACKS } from "../evaluation/eval-packs.js";
import type { RunRecord } from "@syncfusion/ai-contract";
import type { EvalScorer } from "../evaluation/eval-types.js";

/**
 * An item that the eval command line reads.
 *
 * @see {@link runSfEvalCli}
 */
export interface EvalCliItem extends Partial<RunRecord> {
  /**
   * The run the application produced. Default: the item itself.
   */
  produced?: RunRecord;
  /**
   * The run to compare against, for scorers that need one.
   */
  expected?: RunRecord;
}

/**
 * Where the eval command line writes.
 *
 * @see {@link runSfEvalCli}
 */
export interface EvalCliLog {
  /**
   * Writes a normal output line. Default: `console.log`.
   */
  log?(message: string): void;
  /**
   * Writes an error line. Default: `console.error`.
   */
  error?(message: string): void;
}

/**
 * Runs the scorers of a pack on a list of runs, and prints the result. It is the engine of the
 * `syncfusion-ai-eval` command.
 *
 * @param {string[]} [argv] The arguments. `--pack <name>` chooses the pack. The default is `all`.
 * @param {Array<object | {produced: object, expected: object}>} [runs] The runs, or pairs of a
 * produced and an expected run.
 * @param {{log?: Function, error?: Function}} [log] Where to print. The default is the console.
 * @returns {number} `0` when every run passed, `1` when one failed or there are no runs to
 * evaluate, and `2` for an unknown pack name (checked before the runs). It is meant to be the exit
 * code of the command.
 *
 * @example
 * ```js
 * const exitCode = runSfEvalCli(["--pack", "security"], runs);
 * process.exitCode = exitCode;
 * ```
 * @see {@link EvalCliItem}
 * @see {@link EvalCliLog}
 */
export function runSfEvalCli(argv: string[] = [], runs: EvalCliItem[] = [], log: EvalCliLog = console): number {
  trackAiSdk("EvalReplay");
  let packName = "all";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--pack" && argv[i + 1]) {
      packName = argv[i + 1].toLowerCase();
      i += 1;
    }
  }
  const packs: Record<string, readonly EvalScorer[] | undefined> = EVAL_PACKS;
  const scorers = Object.hasOwn(packs, packName) ? packs[packName] : undefined;
  if (!scorers) {
    log.error?.(`eval.pack_unknown: unknown pack '${packName}'. Valid packs: ${Object.keys(EVAL_PACKS).join(", ")}.`);
    return 2;
  }
  if (runs.length === 0) {
    log.error?.("syncfusion-ai-eval: no runs to evaluate.");
    return 1;
  }
  let passedCount = 0;
  let failedCount = 0;

  for (const item of runs) {
    const produced = (item.produced ?? item) as RunRecord;
    const expected = (item.expected ?? item) as RunRecord;
    const scores = scorers.map((s) => s.score(produced, { expectedRun: expected }));
    if (scores.every((s) => s.passed)) {
      passedCount += 1;
    } else {
      failedCount += 1;
      for (const fail of scores.filter((s) => !s.passed)) {
        log.error?.(`FAIL ${produced.id} [${fail.scorerId}]: ${fail.reason}`);
      }
    }
  }

  log.log?.(`syncfusion-ai-eval (${packName}): passed=${passedCount} failed=${failedCount} total=${runs.length}`);
  return failedCount === 0 ? 0 : 1;
}
