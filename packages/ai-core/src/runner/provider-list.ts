// Provider-list mode of SfRunner: validates `providers`, `defaultProviderName` and `routing.order`,
// and builds the
// internal route engine and model resolver that let the existing model-turn executor retry and fail
// over.
import { AIError } from "@syncfusion/ai-contract";
import type { AIProvider } from "@syncfusion/ai-contract";
import { RouteInProcessEngine } from "../routing/route-in-process-engine.js";
import { RouteMemoryCircuitBreaker } from "../routing/route-memory-circuit-breaker.js";
import type { RouteProvider } from "../routing/route-types.js";
import type { RouteOptions, RunnerOptions } from "./runner-options.js";
import type { RunnerModel, RunnerModelResolver, RunnerRouteEngine } from "../routing/runner-route-types.js";

/**
 * What provider-list mode gives the runner.
 *
 * @see {@link SfRunner}
 */
export interface ProviderListSetup {
  /** The copied providers by name. */
  byName: Map<string, AIProvider>;
  /** The internal engine; its provider order is the failover order. None for a direct provider. */
  router: RunnerRouteEngine | undefined;
  /** The model of the one `provider`, called without routing. */
  defaultModel: RunnerModel | undefined;
  /** Finds the model of a candidate by its name. */
  resolver: RunnerModelResolver;
  /** The routing options with a copied `order`. */
  routing: RouteOptions;
}

const LEGACY_INPUTS = ["isLocalOrOnPrem"] as const;

function invalid(message: string): AIError {
  return new AIError(message, { code: "runner.provider_config_invalid" });
}

function checkNames(option: string, names: readonly string[]): void {
  const seen = new Set<string>();
  for (const name of names) {
    if (typeof name !== "string" || name.trim() === "") throw invalid(`${option} contains a blank provider name.`);
    if (seen.has(name)) throw invalid(`${option} lists the provider name '${name}' more than once.`);
    seen.add(name);
  }
}

/**
 * Shows a provider as the model the model-call pipeline calls.
 *
 * @internal
 */
export function toRunnerModel(provider: AIProvider): RunnerModel {
  const model: RunnerModel & { provider: string } = {
    provider: provider.name,
    providerKind: provider.providerKind,
    modelId: provider.modelId,
    isLocalOrOnPrem: provider.isLocalOrOnPrem,
    complete: (request) => provider.complete(request),
  };
  if (typeof provider.streamTurn === "function") model.streamTurn = (request, handlers) => provider.streamTurn!(request, handlers);
  return model;
}

/**
 * Returns the provider-list setup, or `undefined` when the options do not use provider-list mode.
 * Throws `runner.provider_config_invalid` for a bad configuration.
 * @param options The runner options to read `providers`, `defaultProviderName` and `routing.order`
 *   from.
  *
  * @see {@link SfRunner}
 */
export function setUpProviderList(options: RunnerOptions): ProviderListSetup | undefined {
  const { defaultProviderName } = options;
  if (options.provider !== undefined && options.providers !== undefined) throw invalid("provider cannot be combined with providers.");
  const providers = options.provider !== undefined ? [options.provider] : options.providers;
  const order = options.routing?.order;
  if (providers === undefined) {
    if (defaultProviderName !== undefined) throw invalid("defaultProviderName needs providers.");
    if (order !== undefined) throw invalid("routing.order needs providers.");
    return undefined;
  }
  for (const legacy of LEGACY_INPUTS) {
    if (options[legacy] !== undefined && options[legacy] !== null) throw invalid(`providers cannot be combined with ${legacy}.`);
  }
  const customRouter = options.router ?? undefined;
  if (customRouter === undefined && options.routing?.taskKind !== undefined) throw invalid("routing.taskKind is not supported with providers.");
  if (customRouter === undefined && options.routing?.policyTier !== undefined) throw invalid("routing.policyTier is not supported with providers.");
  if (providers.length === 0) throw invalid("providers is empty.");
  const copy = [...providers];
  // One provider that is called directly may have an empty name; its spans then carry no provider.
  if (options.provider === undefined) checkNames("providers", copy.map((p) => p?.name));
  const byName = new Map(copy.map((p) => [p.name, p] as const));
  let candidates: string[];
  if (order !== undefined) {
    if (order.length === 0) throw invalid("routing.order is empty.");
    checkNames("routing.order", order);
    for (const name of order) if (!byName.has(name)) throw invalid(`routing.order names the unknown provider '${name}'.`);
    if (defaultProviderName !== undefined && !byName.has(defaultProviderName)) throw invalid(`defaultProviderName names the unknown provider '${defaultProviderName}'.`);
    candidates = [...order];
  } else if (defaultProviderName !== undefined) {
    if (!byName.has(defaultProviderName)) throw invalid(`defaultProviderName names the unknown provider '${defaultProviderName}'.`);
    candidates = [defaultProviderName];
  } else if (copy.length === 1 || customRouter) {
    candidates = copy.map((p) => p.name);
  } else {
    throw invalid("providers has several entries; set defaultProviderName or routing.order.");
  }
  const routeProviders: RouteProvider[] = candidates.map((name) => {
    const provider = byName.get(name)!;
    return { providerId: name, modelId: provider.modelId, providerKind: provider.providerKind, isLocalOrOnPrem: provider.isLocalOrOnPrem === true };
  });
  const models = new Map(candidates.map((name) => [name, toRunnerModel(byName.get(name)!)] as const));
  const isDirect = options.provider !== undefined && customRouter === undefined && order === undefined;
  return {
    byName,
    defaultModel: isDirect ? models.get(candidates[0]!) : undefined,
    router: isDirect ? undefined : customRouter ?? new RouteInProcessEngine({ providers: routeProviders, circuitBreaker: new RouteMemoryCircuitBreaker() }),
    resolver: (providerId) => models.get(providerId),
    routing: { ...options.routing, ...(order !== undefined ? { order: [...order] } : {}) },
  };
}
