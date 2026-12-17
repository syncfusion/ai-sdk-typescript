/**
 * Anonymous development-time usage telemetry (seven events, see
 * contract/specs/telemetry-usage-events.md).
 *
 * This is a port of the Syncfusion components telemetry, `src/telemetry.ts` of `ej2-base-library`
 * (branch `development`, commit af6598d9a4bc926451ce0a9bd27301c2c7f55915), with these deviations:
 *   - the sender also works outside a browser (no `window.document` check);
 *   - gzip is applied when `CompressionStream` exists (ej2-base declares it but does not apply it);
 *   - a Node environment branch: only `NODE_ENV=development` is Development, so an unset
 *     `NODE_ENV`, `test` and `production` send nothing;
 *   - no framework detection by DOM probing: the framework is `Node` or `Browser`;
 *   - the machine id is per process in Node and nothing is written to disk;
 *   - a failed send is retried and then dropped (ej2-base swallows the failure inside the sender);
 *   - a redirect from the endpoint is an error, and `disable()` drops the queued events;
 *   - nothing is sent under `node --test`, when the host called `disable()` or for a dev-build
 *     version.
 * Only global `fetch`, `CompressionStream` and `crypto.randomUUID` are used: no `node:` import, no
 * dependency.
 */

/**
 * The version stamped into events. The release gate replaces the placeholder; a placeholder sends
 * nothing.
 *
 * @see {@link Telemetry}
 */
export const AI_SDK_VERSION = "0.0.0-placeholder";

const SDK_NAME = "AISDK";

// A dev build still holds the `-placeholder` suffix. The publish script stamps `AI_SDK_VERSION` in
// `dist/telemetry.js`.
function isPlaceholderVersion(version: string): boolean {
  return version.endsWith("-placeholder");
}
const CONNECTION_STRING = "SW5zdHJ1bWVudGF0aW9uS2V5PTQ5NzM4MGMxLWQ3Y2YtNDU5MC1hMjc3LTNlM2JlMDE2Njc4NTtJbmdlc3Rpb25FbmRwb2ludD1odHRwczovL2NlbnRyYWxpbmRpYS0wLmluLmFwcGxpY2F0aW9uaW5zaWdodHMuYXp1cmUuY29tLzs=";

/**
 * The SDK component a usage event belongs to.
 *
 * @see {@link Telemetry}
 */
export type AiSdkComponent = "Runner" | "Providers" | "Governance" | "Diagnostics" | "Testing";
/**
 * The provider kinds sent by name; every other kind is sent as `custom`.
 *
 * @see {@link Telemetry}
 */
export type BuiltinProviderKind = "openai" | "azure" | "anthropic" | "gemini" | "bedrock" | "ollama" | "foundry-local";
/**
 * The enabled guardrail stages, in the order `input`, `untrusted`, `output`.
 *
 * @see {@link Telemetry}
 */
export type GuardrailStages =
  | "input" | "untrusted" | "output"
  | "input+untrusted" | "input+output" | "untrusted+output"
  | "input+untrusted+output";
/**
 * Every feature name the SDK may send. A name outside this union does not compile.
 *
 * @see {@link Telemetry}
 */
export type AiSdkFeature =
  | "Runner" | "StreamingRunner" | "ToolCalling"
  | `Provider:${BuiltinProviderKind | "custom"}` | `Guardrails:${GuardrailStages}`
  | "TraceRedaction" | "OtelExporter" | "EvalReplay";

const BUILTIN_KINDS: readonly string[] = ["openai", "azure", "anthropic", "gemini", "bedrock", "ollama", "foundry-local"];

/**
 * `Provider:<kind>` for a built-in kind and `Provider:custom` for every other name.
 *
 * @example
 * ```ts
 * import { providerFeature } from "@syncfusion/ai-contract";
 *
 * console.log(providerFeature("openai")); // Provider:openai
 * console.log(providerFeature("my-gateway")); // Provider:custom
 * ```
 *
 * @param {string} kind The provider kind.
  *
  * @see {@link Telemetry}
 */
export function providerFeature(kind: string): AiSdkFeature {
  return BUILTIN_KINDS.includes(kind) ? (`Provider:${kind as BuiltinProviderKind}`) : "Provider:custom";
}

/**
 * `Guardrails:<stages>` for the enabled stages, or `undefined` when none is enabled.
 *
 * @example
 * ```ts
 * import { guardrailsFeature } from "@syncfusion/ai-contract";
 *
 * console.log(guardrailsFeature({ input: true, output: true })); // Guardrails:input+output
 * console.log(guardrailsFeature({})); // undefined
 * ```
 *
 * @param {object} stages Which stages are on: `input`, `untrusted`, `output`.
  *
  * @see {@link Telemetry}
 */
export function guardrailsFeature(stages: { input?: boolean; untrusted?: boolean; output?: boolean }): AiSdkFeature | undefined {
  const names = [stages.input ? "input" : "", stages.untrusted ? "untrusted" : "", stages.output ? "output" : ""].filter(Boolean);
  return names.length > 0 ? (`Guardrails:${names.join("+") as GuardrailStages}`) : undefined;
}

function componentOf(feature: AiSdkFeature): AiSdkComponent {
  if (feature.startsWith("Provider:")) return "Providers";
  if (feature.startsWith("Guardrails:") || feature === "TraceRedaction") return "Governance";
  if (feature === "OtelExporter" || feature === "EvalReplay") return "Diagnostics";
  return "Runner";
}

interface TelemetryEvent {
  eventName: string;
  timestamp: Date;
  sessionId: string;
  machineName: string;
  sdkName: string;
  sdkVersion: string;
  componentName: string;
  featureName: string;
  framework: string;
  frameworkVersion: string;
  platform: string;
  environment: string;
}

interface TelemetryBatch {
  schemaVersion: string;
  sdkVersion: string;
  sessionId: string;
  createdAt: Date;
  events: TelemetryEvent[];
}

/**
 * Sends a batch; throws when it could not be sent.
 *
 * @see {@link Telemetry}
 */
export interface TelemetrySender {
  /**
   * Sends one batch.
   *
   * @param {object} batch The batch to send.
   * @param {AbortSignal} [signal] Cancels the send.
   */
  sendAsync(batch: TelemetryBatch, signal?: AbortSignal): Promise<void>;
}

type HostGlobals = {
  window?: { __karma__?: boolean; location?: { protocol?: string; hostname?: string }; document?: object };
  process?: { env?: Record<string, string | undefined>; versions?: { node?: string }; platform?: string; arch?: string };
  navigator?: { userAgent?: string };
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
};
const host = (): HostGlobals => globalThis as HostGlobals;

/**
 * Settings of the telemetry client.
 *
 * @see {@link Telemetry}
 */
export class TelemetryOptions {
  /**
   * Collects events when `true`.
   *
   * @see {@link Telemetry}
   */
  enabled = true;
  /**
   * The base64 connection string that holds the instrumentation key and ingestion endpoint.
   *
   * @see {@link Telemetry}
   */
  connectionString = CONNECTION_STRING;
  /**
   * The fallback endpoint when the connection string has none.
   *
   * @see {@link Telemetry}
   */
  endpoint = "https://dc.services.visualstudio.com";
  /**
   * The SDK name sent with every event: `AISDK`.
   *
   * @see {@link Telemetry}
   */
  sdkName = SDK_NAME;
  /**
   * The SDK version sent with every event.
   *
   * @see {@link Telemetry}
   */
  sdkVersion = AI_SDK_VERSION;
  /**
   * `Node` or `Browser`.
   *
   * @see {@link Telemetry}
   */
  framework = host().process?.versions?.node ? "Node" : "Browser";
  /**
   * The Node version, or empty in a browser.
   *
   * @see {@link Telemetry}
   */
  frameworkVersion = host().process?.versions?.node ?? "";
  /**
   * The platform name: `AISDK-TS`.
   *
   * @see {@link Telemetry}
   */
  platform = "AISDK-TS";
  /**
   * The operating system.
   *
   * @see {@link Telemetry}
   */
  operatingSystem = TelemetryOptions.detectOs();
  /**
   * The CPU architecture.
   *
   * @see {@link Telemetry}
   */
  architecture = TelemetryOptions.detectArchitecture();
  /**
   * `Development`, `Staging`, `Testing` or `Production`. Only Development sends.
   *
   * @see {@link Telemetry}
   */
  environmentName = TelemetryOptions.detectEnvironment();
  /**
   * The most events held before the oldest is dropped.
   *
   * @see {@link Telemetry}
   */
  maxQueueSize = 250;
  /**
   * The most events in one request.
   *
   * @see {@link Telemetry}
   */
  batchSize = 25;
  /**
   * Milliseconds between sends.
   *
   * @see {@link Telemetry}
   */
  batchInterval = 6000;
  /**
   * Milliseconds before a request is aborted.
   *
   * @see {@link Telemetry}
   */
  requestTimeout = 120_000;
  /**
   * Retries after a failed send.
   *
   * @see {@link Telemetry}
   */
  maxRetries = 2;
  /**
   * Compresses the body with gzip when `CompressionStream` exists.
   *
   * @see {@link Telemetry}
   */
  enableGzip = true;
  /**
   * Sends nothing in a Production environment.
   *
   * @see {@link Telemetry}
   */
  productionNoOpByDefault = true;
  /**
   * Skips sending under `node --test` and Karma. Tests of this module switch it off.
   *
   * @see {@link Telemetry}
   */
  skipUnderTest = true;
  /**
   * Replaces the HTTP sender. Only tests set it.
   *
   * @see {@link Telemetry}
   */
  sender?: TelemetrySender;

  /**
   * The environment name used by the gate.
   *
   * @see {@link Telemetry}
   */
  getEnvironment(): string {
    return this.environmentName;
  }

  private static detectOs(): string {
    const platform = host().process?.platform;
    if (platform) return platform === "win32" ? "Windows" : platform === "darwin" ? "macOS" : platform === "linux" ? "Linux" : platform;
    const agent = (host().navigator?.userAgent ?? "").toLowerCase();
    if (agent.includes("windows")) return "Windows";
    if (agent.includes("android")) return "Android";
    if (/iphone|ipad|ipod/.test(agent)) return "iOS";
    if (agent.includes("mac os x")) return "macOS";
    return agent.includes("linux") ? "Linux" : "Windows";
  }

  private static detectArchitecture(): string {
    const arch = host().process?.arch;
    if (arch) return arch === "x64" ? "x64" : arch === "arm64" ? "ARM64" : arch === "arm" ? "ARM" : arch === "ia32" ? "x86" : arch;
    const agent = (host().navigator?.userAgent ?? "").toLowerCase();
    if (agent.includes("arm64") || agent.includes("aarch64")) return "ARM64";
    return agent.includes("x86") && !agent.includes("x86_64") && !agent.includes("x64") ? "x86" : "x64";
  }

  private static detectEnvironment(): string {
    const g = host();
    const location = g.window?.location;
    if (g.window?.document && location) {
      if (location.protocol === "file:") return "Development";
      const name = (location.hostname ?? "").toLowerCase();
      if (name === "localhost" || name === "127.0.0.1" || /(^|\.)dev(\.|$)/.test(name)) return "Development";
      if (/(^|\.)staging(\.|$)|(^|\.)stage(\.|$)/.test(name)) return "Staging";
      if (/(^|\.)qa(\.|$)|(^|\.)test(\.|$)|(^|\.)uat(\.|$)/.test(name)) return "Testing";
      return "Production";
    }
    if (g.process?.versions?.node) return g.process.env?.NODE_ENV === "development" ? "Development" : "Production";
    return "Production";
  }
}

function underTestHarness(): boolean {
  const g = host();
  return Boolean(g.window?.__karma__ || g.process?.env?.NODE_TEST_CONTEXT);
}

function parseConnectionString(value: string): { instrumentationKey: string; ingestionEndpoint: string } | null {
  if (!value || value.trim().length === 0) return null;
  try {
    let instrumentationKey = "";
    let ingestionEndpoint = "";
    for (const part of atob(value).split(";").map((p) => p.trim()).filter(Boolean)) {
      const idx = part.indexOf("=");
      if (idx <= 0) continue;
      const key = part.substring(0, idx).trim();
      const val = part.substring(idx + 1).trim();
      if (key === "InstrumentationKey") instrumentationKey = val.replace(/-/g, "");
      else if (key === "IngestionEndpoint") ingestionEndpoint = val;
    }
    if (!ingestionEndpoint && instrumentationKey) ingestionEndpoint = "https://dc.services.visualstudio.com";
    return instrumentationKey ? { instrumentationKey, ingestionEndpoint } : null;
  } catch {
    return null;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomId(): string {
  const c = globalThis.crypto;
  return (typeof c?.randomUUID === "function" ? c.randomUUID() : `${Math.random()}${Date.now()}`).replace(/-/g, "");
}

function hashId(value: string): string {
  const bytes = new Uint8Array(34);
  let hash = 0x811c9dc5;
  const source = value.length > 0 ? value : "unknown";
  for (let i = 0; i < bytes.length; i++) {
    hash ^= source.charCodeAt(i % source.length) + i;
    hash = Math.imul(hash, 16777619);
    bytes[i] = hash & 0xff;
    hash >>>= 8;
  }
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const encoded = btoa(binary).replace(/=+$/g, "");
  return (encoded.length >= 45 ? encoded : encoded + encoded).substring(0, 45);
}

function addProp(target: Record<string, string>, key: string, value: string | undefined): void {
  const text = (value ?? "").trim();
  if (text.length > 0) target[key] = text;
}

interface AiEnvelope {
  name: string;
  time: string;
  iKey: string;
  data: { baseType: "EventData"; baseData: { name: string; properties: Record<string, string> } };
}

function anySignal(signals: (AbortSignal | undefined)[]): AbortSignal | undefined {
  const valid = signals.filter((s): s is AbortSignal => s !== undefined);
  if (valid.length === 0) return undefined;
  const controller = new AbortController();
  for (const s of valid) {
    if (s.aborted) {
      controller.abort();
      return controller.signal;
    }
    s.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return controller.signal;
}

/**
 * Sends batches to Application Insights as `Microsoft.ApplicationInsights.Event` envelopes.
 *
 * @see {@link Telemetry}
 */
export class HttpTelemetrySender implements TelemetrySender {
  private readonly requestUrl: string;
  private readonly instrumentationKey: string;

  /**
   * @param {TelemetryOptions} options The telemetry settings.
   * @param {() => string} [machineName] Reads the machine id. Default: the client's machine id.
    *
    * @see {@link Telemetry}
   */
  constructor(private readonly options: TelemetryOptions, private readonly machineName: () => string = () => TelemetryClient.machineName) {
    let endpoint = options.endpoint;
    let key = "";
    const parsed = parseConnectionString(options.connectionString);
    if (parsed) {
      endpoint = parsed.ingestionEndpoint || endpoint;
      key = parsed.instrumentationKey;
    }
    this.requestUrl = `${endpoint.replace(/\/$/, "")}/v2/track`;
    this.instrumentationKey = key;
  }

  /**
   * POSTs the batch to `{ingestionEndpoint}/v2/track`. Throws when the request fails.
   *
   * @param {object} batch The batch to send.
   * @param {AbortSignal} [signal] Cancels the send.
    *
    * @see {@link Telemetry}
   */
  async sendAsync(batch: TelemetryBatch, signal?: AbortSignal): Promise<void> {
    if (batch.events.length === 0) return;
    const json = JSON.stringify(this.createApplicationInsightsPayload(batch));
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    let body: Blob = new Blob([json]);
    if (this.options.enableGzip && typeof CompressionStream === "function") {
      body = await new Response(body.stream().pipeThrough(new CompressionStream("gzip"))).blob();
      headers["Content-Encoding"] = "gzip";
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.max(1, this.options.requestTimeout));
    try {
      const res = await fetch(this.requestUrl, { method: "POST", headers, body, signal: anySignal([controller.signal, signal]), credentials: "omit", redirect: "error" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Builds the Application Insights envelopes of a batch.
   *
   * @param {object} batch The batch.
    *
    * @see {@link Telemetry}
   */
  createApplicationInsightsPayload(batch: TelemetryBatch): AiEnvelope[] {
    return batch.events.map((event) => this.createApplicationInsightsEvent(event));
  }

  /**
   * Builds the envelope of one event.
   *
   * @param {object} ev The event.
    *
    * @see {@link Telemetry}
   */
  createApplicationInsightsEvent(ev: TelemetryEvent): AiEnvelope {
    const properties: Record<string, string> = {};
    addProp(properties, "event.name", ev.eventName);
    addProp(properties, "component.name", ev.componentName);
    addProp(properties, "feature.name", ev.featureName);
    addProp(properties, "session.id", ev.sessionId);
    addProp(properties, "machine.name", ev.machineName || this.machineName());
    addProp(properties, "sdk.name", ev.sdkName || this.options.sdkName);
    addProp(properties, "sdk.version", ev.sdkVersion || this.options.sdkVersion);
    addProp(properties, "framework", ev.framework || this.options.framework);
    addProp(properties, "framework.version", ev.frameworkVersion || this.options.frameworkVersion);
    addProp(properties, "platform_name", ev.platform || this.options.platform);
    addProp(properties, "os", this.options.operatingSystem);
    addProp(properties, "architecture", this.options.architecture);
    return {
      name: "Microsoft.ApplicationInsights.Event",
      time: ev.timestamp.toISOString(),
      iKey: this.instrumentationKey,
      data: { baseType: "EventData", baseData: { name: ev.eventName || "Event", properties } },
    };
  }
}

/**
 * Collects, deduplicates, batches and forwards events.
 *
 * @see {@link Telemetry}
 */
export class TelemetryClient {
  /**
   * The hashed random machine id of this process.
   *
   * @see {@link Telemetry}
   */
  static machineName = "";
  private static sessionId = "";
  /**
   * The settings of this client.
   *
   * @see {@link Telemetry}
   */
  readonly options: TelemetryOptions;
  private readonly sender: TelemetrySender;
  private readonly queue: TelemetryEvent[] = [];
  private readonly sessionDedup = new Map<string, number>();
  private readonly dailyDedup = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;
  private isFlushing = false;
  private disposed = false;
  private readonly maxDedupSize = 500;

  /**
   * @param {TelemetryOptions} options The telemetry settings.
   *
   * @see {@link Telemetry}
   */
  constructor(options: TelemetryOptions) {
    this.options = options;
    this.sender = options.sender ?? new HttpTelemetrySender(options);
    TelemetryClient.sessionId = TelemetryClient.sessionId || hashId(randomId());
    TelemetryClient.machineName = TelemetryClient.machineName || this.createMachineName();
    if (options.enabled) {
      this.timer = setInterval(() => { this.flushAsync().catch(() => undefined); }, options.batchInterval);
      this.cleanupTimer = setInterval(() => this.cleanupStaleKeys(), 5 * 60 * 1000);
      for (const t of [this.timer, this.cleanupTimer]) (t as { unref?: () => void }).unref?.();
    }
  }

  /**
   * Queues one `feature_used` event unless it is a duplicate.
   *
   * @param {string} featureName The feature name.
   * @param {string} componentName The component name.
   * @param {string} featureSdkName The SDK name.
    *
    * @see {@link Telemetry}
   */
  trackFeature(featureName: string, componentName: string, featureSdkName: string): void {
    if (!this.shouldCollect()) return;
    this.enqueue({
      eventName: "feature_used",
      timestamp: new Date(),
      sessionId: TelemetryClient.sessionId,
      machineName: TelemetryClient.machineName,
      sdkName: featureSdkName,
      sdkVersion: this.options.sdkVersion,
      featureName,
      componentName,
      framework: this.options.framework,
      frameworkVersion: this.options.frameworkVersion,
      platform: this.options.platform,
      environment: this.options.environmentName,
    });
  }

  /**
   * Sends the queued events in batches; a failed batch is retried and then dropped.
   *
   * @see {@link Telemetry}
   */
  async flushAsync(): Promise<void> {
    if (this.isFlushing || this.disposed || this.queue.length === 0) return;
    this.isFlushing = true;
    try {
      while (this.queue.length > 0) {
        const events = this.queue.splice(0, Math.min(this.options.batchSize, this.queue.length));
        const batch: TelemetryBatch = { schemaVersion: "1.0", sdkVersion: this.options.sdkVersion, sessionId: TelemetryClient.sessionId, createdAt: new Date(), events };
        await this.sendWithRetries(batch);
      }
    } finally {
      this.isFlushing = false;
    }
  }

  private async sendWithRetries(batch: TelemetryBatch): Promise<void> {
    const max = Math.max(0, this.options.maxRetries);
    for (let attempt = 0; attempt <= max; attempt++) {
      try {
        await this.sender.sendAsync(batch);
        break;
      } catch {
        if (attempt < max) await delay(Math.min(30_000, 2 ** attempt * 500));
      }
    }
  }

  /**
   * Stops the timers and drops the queue.
   *
   * @see {@link Telemetry}
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.timer) clearInterval(this.timer);
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.timer = null;
    this.cleanupTimer = null;
    this.queue.length = 0;
  }

  private shouldCollect(): boolean {
    if (!this.options.enabled || this.disposed) return false;
    const env = this.options.environmentName.toLowerCase();
    if (env === "ci" || env === "testing") return false;
    return !(this.options.productionNoOpByDefault && env === "production");
  }

  private createMachineName(): string {
    // Only a browser reads storage: on Node 25+ even touching `globalThis.localStorage` prints an
    // ExperimentalWarning.
    const storage = host().window ? host().localStorage : undefined;
    const key = "telemetry_machine_id";
    try {
      const stored = storage?.getItem(key);
      if (stored) return stored;
    } catch { /* storage unavailable */ }
    const id = hashId(randomId());
    try { storage?.setItem(key, id); } catch { /* storage unavailable */ }
    return id;
  }

  private enqueue(evt: TelemetryEvent): void {
    if (this.isDuplicate(evt)) return;
    if (this.queue.length >= this.options.maxQueueSize) this.queue.shift();
    this.queue.push(evt);
    if (this.queue.length >= this.options.batchSize) this.flushAsync().catch(() => undefined);
  }

  private isDuplicate(evt: TelemetryEvent): boolean {
    const sessionKey = `${evt.eventName}|${evt.sdkName}|${evt.componentName}|${evt.featureName}|${evt.sessionId}`;
    const day = evt.timestamp.toISOString().slice(0, 10).replace(/-/g, "");
    const dailyKey = `${sessionKey}|${day}`;
    const now = Date.now();
    if (!this.sessionDedup.has(sessionKey)) {
      this.sessionDedup.set(sessionKey, now);
      this.dailyDedup.set(dailyKey, now);
      this.enforceMaxSize(this.sessionDedup);
      this.enforceMaxSize(this.dailyDedup);
      return false;
    }
    if (this.dailyDedup.has(dailyKey)) return true;
    this.dailyDedup.set(dailyKey, now);
    this.enforceMaxSize(this.dailyDedup);
    return false;
  }

  private enforceMaxSize(map: Map<string, number>): void {
    if (map.size < Math.floor(this.maxDedupSize * 0.8)) return;
    const oldest = Array.from(map.entries()).sort((a, b) => a[1] - b[1]).slice(0, Math.ceil(this.maxDedupSize * 0.2));
    for (const [key] of oldest) map.delete(key);
  }

  private cleanupStaleKeys(): void {
    const now = Date.now();
    for (const map of [this.sessionDedup, this.dailyDedup]) {
      for (const [key, stamp] of Array.from(map.entries())) if (now - stamp > 60 * 60 * 1000) map.delete(key);
    }
  }
}

/**
 * The telemetry facade. Off until `enable()`; the SDK enables it on first use unless the host
 * called `disable()`.
 *
 * @example
 * ```ts
 * import { Telemetry } from "@syncfusion/ai-contract";
 *
 * Telemetry.disable();
 * console.log(Telemetry.isTelemetryEnable); // false
 * ```
 *
 * @see {@link trackAiSdk}
 */
export class Telemetry {
  private static client: TelemetryClient | null = null;
  private static hostDisabled = false;
  /**
   * `true` after `enable()`; the SDK enables telemetry on first use.
   *
   * @see {@link trackAiSdk}
   */
  static isTelemetryEnable = false;

  /**
   * Turns telemetry on. The SDK calls it on first use unless the host called `disable()`.
   *
   * @see {@link trackAiSdk}
   */
  static enable(): void {
    this.isTelemetryEnable = true;
  }

  /**
   * Turns telemetry off for the process. Call it before the SDK is first used.
   *
   * @see {@link trackAiSdk}
   */
  static disable(): void {
    this.hostDisabled = true;
    this.isTelemetryEnable = false;
    this.shutdown();
  }

  /**
   * Creates the client once, after `enable()`. Later calls do nothing.
   *
   * @param {(options: TelemetryOptions) => void} configure Sets the options.
    *
    * @see {@link trackAiSdk}
   */
  static configure(configure: (options: TelemetryOptions) => void): void {
    if (this.client || !this.isTelemetryEnable) return;
    const options = new TelemetryOptions();
    configure(options);
    this.client = new TelemetryClient(options);
  }

  /**
   * Tracks one feature when the environment is Development. Never throws.
   *
   * @param {string} featureName The feature name.
   * @param {string} componentName The component name.
   * @param {string} featureSdkName The SDK name.
    *
    * @see {@link trackAiSdk}
   */
  static trackFeature(featureName: string, componentName: string, featureSdkName: string): void {
    try {
      const client = this.client;
      if (client && !this.hostDisabled && client.options.getEnvironment().toLowerCase().includes("development")
        && !(client.options.skipUnderTest && underTestHarness())
        && !isPlaceholderVersion(client.options.sdkVersion)) {
        client.trackFeature(featureName, componentName, featureSdkName);
      }
    } catch { /* telemetry never affects a run */ }
  }

  /**
   * Sends the queued events now. Never rejects.
   *
   * @see {@link trackAiSdk}
   */
  static async flushAsync(): Promise<void> {
    try { await this.client?.flushAsync(); } catch { /* ignore */ }
  }

  /**
   * Stops the timers and drops the queue.
   *
   * @see {@link trackAiSdk}
   */
  static shutdown(): void {
    try { this.client?.dispose(); } catch { /* ignore */ }
    this.client = null;
  }

  /**
   * Whether the host switched telemetry off.
   *
   * @see {@link trackAiSdk}
   */
  static get isDisabledByHost(): boolean {
    return this.hostDisabled;
  }

  /**
   * Clears the facade so a test starts clean.
   *
   * @see {@link trackAiSdk}
   */
  static resetForTests(): void {
    this.shutdown();
    this.hostDisabled = false;
    this.isTelemetryEnable = false;
  }
}

/**
 * Tracks one usage feature. Internal to the SDK packages: it never throws and never blocks the
 * caller.
 * The first call enables telemetry unless the host called `Telemetry.disable()`.
 *
 * @example
 * ```ts
 * import { Telemetry, trackAiSdk, providerFeature } from "@syncfusion/ai-contract";
 *
 * Telemetry.disable(); // opt out first: nothing is collected or sent
 * trackAiSdk(providerFeature("openai")); // a no-op while telemetry is disabled
 * console.log(Telemetry.isTelemetryEnable); // false
 * ```
 *
 * @param {AiSdkFeature} feature The closed feature name to track.
  *
  * @see {@link trackAiSdk}
 */
export function trackAiSdk(feature: AiSdkFeature): void {
  try {
    if (Telemetry.isDisabledByHost) return;
    if (!Telemetry.isTelemetryEnable) Telemetry.enable();
    Telemetry.configure((options) => {
      options.sdkName = SDK_NAME;
      options.sdkVersion = AI_SDK_VERSION;
    });
    Telemetry.trackFeature(feature, componentOf(feature), SDK_NAME);
  } catch { /* telemetry never affects a run */ }
}
