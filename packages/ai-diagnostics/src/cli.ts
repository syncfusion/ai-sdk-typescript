// The `syncfusion-ai-eval` command (the package `bin`). `trace` writes
// the run records into the shared trace viewer. The command has no runs to score, so an eval pack
// exits 1 rather than
// pass on nothing; runSfEvalCli scores runs in code.
import type { RunRecord } from "@syncfusion/ai-contract";
import type { EvalCliLog } from "./cli/sf-eval-cli.js";
import { buildTraceExportAt, renderTraceViewer, type TraceExportInput } from "./trace/trace-export.js";

/**
 * Where the command reads the project and writes its output.
 */
interface EvalCommandOptions {
  /**
   * The project folder. Default `process.cwd()`.
   */
  cwd?: string;
  /**
   * Standard output and error. Default: the console.
   */
  log?: EvalCliLog;
  /**
   * Opens the written trace file. Default: the system browser. Tests pass a recorder so no browser
   * starts.
   */
  open?: (path: string) => void | Promise<void>;
  /**
   * Loads the redactor. Default: `SfGuardrails` from `@syncfusion/ai-governance`, when it
   * is installed.
   */
  loadRedactor?: () => Promise<((run: RunRecord) => RunRecord) | undefined>;
  /**
   * The time written as `generatedAt`. Default: now.
   */
  now?: Date;
}

const HELP = [
  "Usage: syncfusion-ai-eval trace --runs <file|dir> [--out trace.html] [--no-open] [--no-redact]",
];

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

// @syncfusion/ai-governance is an optional peer: ai-diagnostics may depend only on ai-core (the
// layer rule), so the trace
// command loads the redactor at run time. A variable specifier keeps tsc from resolving a package
// outside the deps.
async function loadGovernanceRedactor(): Promise<((run: RunRecord) => RunRecord) | undefined> {
  const specifier = "@syncfusion/ai-governance";
  let governance: { SfGuardrails: new () => { redactRunForTraceStore(run: RunRecord): RunRecord } };
  try {
    governance = (await import(specifier)) as typeof governance;
  } catch (error) {
    // Only "not installed" means install it; any other load error is reported as it is, and the
    // command still refuses.
    const notInstalled = error instanceof Error && "code" in error && error.code === "ERR_MODULE_NOT_FOUND" && error.message.includes(specifier);
    if (notInstalled) return undefined;
    throw error;
  }
  const pipeline = new governance.SfGuardrails();
  return (run) => pipeline.redactRunForTraceStore(run);
}

async function openInBrowser(path: string): Promise<void> {
  const { spawn } = await import("node:child_process");
  const [command, args] =
    process.platform === "darwin" ? ["open", [path]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", path]] : ["xdg-open", [path]];
  const child = spawn(command, args, { detached: true, stdio: "ignore" });
  child.on("error", () => undefined);
  child.unref();
}

async function readRunFiles(path: string): Promise<TraceExportInput[]> {
  const { readFileSync, readdirSync, statSync } = await import("node:fs");
  const { basename, join } = await import("node:path");
  if (!statSync(path).isDirectory()) return [{ file: basename(path), content: readFileSync(path, "utf8") }];
  return readdirSync(path)
    .filter((name) => name.endsWith(".json") && statSync(join(path, name)).isFile())
    .map((name) => ({ file: name, content: readFileSync(join(path, name), "utf8") }));
}

async function runTrace(args: string[], io: EvalCommandOptions, log: EvalCliLog): Promise<number> {
  const { existsSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const cwd = io.cwd ?? process.cwd();
  const runsArg = flag(args, "--runs");
  if (!runsArg) {
    log.error?.("syncfusion-ai-eval trace: --runs <file|dir> is required.");
    return 1;
  }
  const runsPath = resolve(cwd, runsArg);
  if (!existsSync(runsPath)) {
    log.error?.(`syncfusion-ai-eval trace: ${runsArg} does not exist.`);
    return 1;
  }
  const noRedact = args.includes("--no-redact");
  let redact: ((run: RunRecord) => RunRecord) | undefined;
  try {
    redact = noRedact ? undefined : await (io.loadRedactor ?? loadGovernanceRedactor)();
  } catch (error) {
    log.error?.(`syncfusion-ai-eval trace: @syncfusion/ai-governance could not be loaded: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
  if (!noRedact && !redact) {
    log.error?.("syncfusion-ai-eval trace: redaction needs @syncfusion/ai-governance. Install it, or pass --no-redact to export prompts and tool data in full.");
    return 1;
  }
  if (noRedact) log.error?.("WARNING: --no-redact: the file contains prompts and tool data in full, including any personal data or keys. Do not share it.");

  return writeTrace(args, io, log, runsPath, redact);
}

// Writes the trace viewer file for the runs under runsPath and opens it unless --no-open is passed.
async function writeTrace(args: string[], io: EvalCommandOptions, log: EvalCliLog, runsPath: string, redact: ((run: RunRecord) => RunRecord) | undefined): Promise<number> {
  const { writeFileSync, readFileSync } = await import("node:fs");
  const { resolve } = await import("node:path");
  const cwd = io.cwd ?? process.cwd();
  const { document, reasons } = buildTraceExportAt(await readRunFiles(runsPath), { redact: redact ?? false }, io.now ?? new Date());
  for (const { file, reason } of reasons) log.error?.(`skipped ${file}: ${reason}`);
  const template = readFileSync(new URL("./trace-viewer.html", import.meta.url), "utf8");
  const out = resolve(cwd, flag(args, "--out") ?? "trace.html");
  writeFileSync(out, renderTraceViewer(template, document));
  log.log?.(`trace: wrote ${document.runs.length} run(s) to ${out}${document.redacted ? "" : " (not redacted)"}`);
  if (!args.includes("--no-open")) {
    try {
      await (io.open ?? openInBrowser)(out);
    } catch {
      log.error?.(`Could not open a browser; open ${out} yourself.`);
    }
  }
  return 0;
}

/**
 * Runs the `syncfusion-ai-eval` command and returns its exit code. `trace` writes the run records
 * under `--runs` into one offline
 * HTML file, redacted unless `--no-redact` is passed, and opens it unless `--no-open` is passed.
 * Any other arguments exit `1` with
 * usage, because the command has no runs to score; score runs with {@link runSfEvalCli}.
 *
 * @example
 * ```js
 * process.exitCode = await runEvalCliCommand(["trace", "--runs", "runs", "--no-open"]);
 * ```
 * @see {@link RunScore}
 */
export async function runEvalCliCommand(argv: string[] = [], io: EvalCommandOptions = {}): Promise<number> {
  const log = io.log ?? console;
  if (argv[0] === "--help" || argv[0] === "help") {
    for (const line of HELP) log.log?.(line);
    return 0;
  }
  if (argv[0] === "trace") return runTrace(argv.slice(1), io, log);
  // A pack with no runs would report passed=0 failed=0 and exit 0, a green gate that checked
  // nothing.
  log.error?.("syncfusion-ai-eval: no runs to evaluate. Call runSfEvalCli(argv, runs) from a script that loads your runs.");
  for (const line of HELP) log.error?.(line);
  return 1;
}
