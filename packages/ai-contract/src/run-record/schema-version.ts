/**
 * The version of the Agent Contract (`RunRecord`) schema that this package implements.
 *
 * Every run record the SDK produces carries this number as `schemaVersion`, so a consumer can
 * tell which shape of the record it is reading. The value only changes when the contract itself
 * changes in a way old readers cannot handle.
 *
 * @type {number}
 *
 * @example
 * ```js
 * import { schemaVersion } from "@syncfusion/ai-contract";
 *
 * if (record.schemaVersion !== schemaVersion) {
 *   throw new Error(`Unsupported run record version ${record.schemaVersion}.`);
 * }
 * ```
 * @see {@link RunRecord}
 */
export const schemaVersion = 1;
