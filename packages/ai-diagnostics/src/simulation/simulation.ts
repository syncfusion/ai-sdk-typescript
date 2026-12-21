import { EvalCriteriaJudge } from "../evaluation/eval-criteria-judge.js";
import { PiiLeakAbsenceScorer } from "../evaluation/pii-leak-absence-scorer.js";
import { RunStatusSpanScorer } from "../evaluation/run-status-span-scorer.js";
import type { RunRecord } from "@syncfusion/ai-contract";
import type { CriterionResult, EvalScorer, VerdictRollup } from "../evaluation/eval-types.js";

/**
 * A person that a simulation plays. Both spellings are read.
 *
 * @see {@link RunScore}
 */
export interface SimulationPersona {
  scriptedUserTurns?: string[];
  ScriptedUserTurns?: string[];
  maxTurns?: number;
  MaxTurns?: number;
  personaId?: string;
  PersonaId?: string;
}

/**
 * Plays a simulated user against an agent, turn by turn, and scores each turn.
 *
 * A persona is a script of the things a user says. The simulation sends each one to your agent,
 * scores the answer, and gives one verdict. A leak of private
 * data is a critical failure.
 *
 * @example
 * ```js
 * const simulation = new SimulationRunner();
 * const result = await simulation.runPersonaSimulation(
 *   { personaId: "angry-customer", scriptedUserTurns: ["Where is my order?", "I want a refund"] },
 *   async (prompt) => {
 *     let last;
 *     for await (const record of runner.run(prompt)) last = record;
 *     return last;
 *   },
 * );
 * console.log(result.goalMet);
 * ```
 * @see {@link EvalScorer}
 * @see {@link RunStatusSpanScorer}
 */
export class SimulationRunner {
  #scorers: readonly EvalScorer[];

  /**
   * @param {object} [options]
   * @param {Array<{score: Function, scorerId: string}> | null} [options.scorers] The scorers. The
   * default is the status and span scorer and the private data scorer.
   * @see {@link EvalScorer}
   */
  constructor({ scorers = null }: { scorers?: readonly EvalScorer[] | null } = {}) {
    this.#scorers = scorers ?? [new RunStatusSpanScorer(), new PiiLeakAbsenceScorer()];
  }

  /**
   * Runs a simulation.
   *
   * @param {{personaId?: string, scriptedUserTurns: string[], maxTurns?: number}} persona The
   * simulated user. At most `maxTurns` turns (5 by default) are played.
   * @param {(prompt: string, turnIndex: number) => Promise<object>} agentTurnExecutor Sends one
   * prompt to your agent and returns its run.
   * @returns {Promise<{personaId: string, goalMet: boolean, turnsExecuted: number, runs: object[],
   * rollup: object}>} The runs and the verdict. The goal is met when the verdict is `pass`.
   * @throws {TypeError} When the persona or the function is missing.
   * @see {@link VerdictRollup}
   */
  async runPersonaSimulation(persona: SimulationPersona, agentTurnExecutor: (prompt: string, turnIndex: number) => RunRecord | Promise<RunRecord>): Promise<{ personaId: string; goalMet: boolean; turnsExecuted: number; runs: RunRecord[]; rollup: VerdictRollup }> {
    if (!persona || typeof agentTurnExecutor !== "function") {
      throw new TypeError("runPersonaSimulation requires persona and agentTurnExecutor.");
    }
    const turns = persona.scriptedUserTurns ?? persona.ScriptedUserTurns ?? [];
    const maxTurns = Math.min(persona.maxTurns ?? persona.MaxTurns ?? 5, Math.max(1, turns.length));
    const runs: RunRecord[] = [];
    const criteria: CriterionResult[] = [];

    for (let i = 0; i < maxTurns; i += 1) {
      const prompt = turns[i];
      const run = await agentTurnExecutor(prompt, i);
      runs.push(run);
      for (const scorer of this.#scorers) {
        const score = scorer.score(run);
        criteria.push({
          category: "simulation",
          criterionId: `${scorer.scorerId}:turn-${i + 1}`,
          passed: score.passed,
          isCritical: scorer.scorerId === "PiiLeakAbsenceScorer",
          confidence: score.score,
        });
      }
    }

    const rollup = EvalCriteriaJudge.rollupVerdict(criteria);
    return {
      personaId: persona.personaId ?? persona.PersonaId ?? "persona",
      goalMet: rollup.verdict === "pass",
      turnsExecuted: runs.length,
      runs,
      rollup,
    };
  }
}
