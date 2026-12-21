interface AmbientScopeStorage {
  getStore(): TenantIdentityContext | null | undefined;
  run<R>(store: TenantIdentityContext | null, callback: () => R): R;
}

function createAmbientScopeStorage(): AmbientScopeStorage {
  if (typeof process !== "undefined" && typeof process.getBuiltinModule === "function") {
    try {
      const asyncHooks = process.getBuiltinModule("node:async_hooks");
      if (asyncHooks?.AsyncLocalStorage) {
        return new asyncHooks.AsyncLocalStorage() as AmbientScopeStorage;
      }
    } catch {
      // Fallback to in-memory stack in non-Node / browser environments.
    }
  }
  let currentStore: TenantIdentityContext | null | undefined = undefined;
  return {
    getStore() {
      return currentStore;
    },
    run<R>(store: TenantIdentityContext | null, callback: () => R): R {
      const prev = currentStore;
      currentStore = store;
      try {
        return callback();
      } finally {
        currentStore = prev;
      }
    },
  };
}

const ambientIdentityStorage = createAmbientScopeStorage();

/**
 * Carries the identity of the person on whose behalf code is currently running, without passing
 * it through every function call.
 *
 * It is backed by Node's `AsyncLocalStorage`, so the identity set by
 * {@link TenantIdentityScope.run}
 * follows the work across `await` boundaries and is invisible to unrelated work that runs at the
 * same time. Tools read it with {@link TenantIdentityScope.current} to act as that user.
 *
 * @namespace
 *
 * @example
 * ```js
 * import { TenantIdentityScope } from "@syncfusion/ai-contract";
 *
 * await TenantIdentityScope.run({ userId: "u-42" }, async () => {
 *   const who = TenantIdentityScope.current; // { userId: "u-42" }
 * });
 * ```
 * @see {@link TenantIdentityContext}
 */
export const TenantIdentityScope = {
  /**
   * The identity of the current scope, or `null` when code is running outside any scope.
   *
   * @type {object | null}
   */
  get current() {
    return ambientIdentityStorage.getStore() ?? null;
  },
  /**
   * Runs `callback` with `identity` as the current identity.
   *
   * The identity is visible to `callback` and to everything it awaits, and is restored to its
   * previous value when `callback` finishes.
   *
   * @param {object | null | undefined} identity The identity to expose. `undefined` is treated as
   * `null`.
   * @param {() => R} callback The work to run inside the scope.
   * @returns {R} Whatever `callback` returns, including a promise when it is async.
   */
  run<R>(identity: TenantIdentityContext | null | undefined, callback: () => R): R {
    return ambientIdentityStorage.run(identity ?? null, callback);
  },
};

/**
 * The identity of the person on whose behalf code is running (opaque to the contract; hosts define
 * its fields).
 *
 * A `delegatedAccessToken` field, when present, is a secret for calling downstream services as the
 * user. The SDK never logs it and never writes it to a run record, span or audit record. Do not
 * serialize the identity yourself.
 *
 * @see {@link TenantIdentityScope}
 * @see {@link RunnerIdentity}
 */
export type TenantIdentityContext = Record<string, unknown>;
