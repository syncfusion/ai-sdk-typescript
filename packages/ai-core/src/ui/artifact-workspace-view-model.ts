/** Builds the view model of the artifact workspace. */
import { ChangeReviewViewModel } from "./change-review-view-model.js";
import { ChangeReviewHunk } from "./change-review-hunk.js";

/**
 * The ways an artifact can be shown: `Preview`, `Diff` and `Source`.
 *
 * @type {ReadonlyArray<string>}
 *
 * @see {@link SfRunner}
 */
export const ARTIFACT_VIEW_MODES = Object.freeze(["Preview", "Diff", "Source"] as const);

/**
 * How an artifact can be shown.
 *
 * @see {@link SfRunner}
 */
export type ArtifactViewMode = (typeof ARTIFACT_VIEW_MODES)[number];

/**
 * One version of a document or file that the assistant produced.
 *
 *
 *
 * @example
 * ```ts
 * import { ArtifactItem } from "@syncfusion/ai-core/ui";
 *
 * const item = new ArtifactItem({
 *   id: "report",
 *   title: "Quarterly report",
 *   type: "A2UI",
 *   version: 1,
 *   contentPayload: {},
 * });
 * console.log(item.title, item.version); // Quarterly report 1
 * ```
 *
 * @see {@link SfRunner}
 */
export class ArtifactItem {
  /**
   * The artifact identifier.
   *
   * @see {@link SfRunner}
   */
  readonly id: string;
  /**
   * The type, such as document or table.
   *
   * @see {@link SfRunner}
   */
  readonly type: string;
  /**
   * The content.
   *
   * @see {@link SfRunner}
   */
  readonly contentPayload: unknown;
  /**
   * The title.
   *
   * @see {@link SfRunner}
   */
  readonly title: string;
  /**
   * The version number.
   *
   * @see {@link SfRunner}
   */
  readonly version: number;
  /**
   * @param {object} options
   * @param {string} options.artifactId The id of the artifact.
   * @param {string} options.title The title.
   * @param {string} options.artifactType The type, for example `A2UI`.
   * @param {number} options.version The version number.
   * @param {unknown} options.contentPayload The content.
   * @see {@link SfRunner}
   */
  constructor({ id: artifactId, title, type: artifactType, version, contentPayload }: { id: string; title: string; type: string; version: number; contentPayload: unknown }) {
    this.id = artifactId;
    this.title = title;
    this.type = artifactType;
    this.version = version;
    this.contentPayload = contentPayload;
  }
}

/**
 * The side panel that lists and shows the artifacts the assistant produced, with their versions.
 *
 * Each time the assistant updates an artifact, a new version is added, and the panel shows the
 * latest. The person can
 * pick an older version, switch between preview, diff and source, and compare a version with the
 * one before.
 *
 * @example
 * ```js
 * const workspace = new ArtifactWorkspaceViewModel();
 * workspace.openOrUpdateArtifact("report-1", "Q3 report", "Document", { text: "Draft" });
 * workspace.openOrUpdateArtifact("report-1", "Q3 report", "Document", { text: "Final" });
 * const diff = workspace.buildVersionDiff(); // v1 -> v2
 * ```
 *
 * @see {@link SfRunner}
 */
export class ArtifactWorkspaceViewModel {
  /**
   * The artifact being shown, or null.
   *
   * @see {@link SfRunner}
   */
  get activeArtifactId(): string | null {
    return this.#activeArtifactId;
  }

  #activeArtifactId: string | null;
  /**
   * The version being shown.
   *
   * @see {@link SfRunner}
   */
  get activeVersion(): number {
    return this.#activeVersion;
  }

  #activeVersion: number;
  /**
   * Gets how the artifact is shown. Default: `ArtifactViewMode.preview`.
   *
   * @see {@link SfRunner}
   */
  get activeViewMode(): ArtifactViewMode {
    return this.#activeViewMode;
  }

  #activeViewMode: ArtifactViewMode;
  /**
   * Whether the workspace is open.
   *
   * @see {@link SfRunner}
   */
  get isOpen(): boolean {
    return this.#isOpen;
  }

  #isOpen: boolean;
  #versionsByArtifact = new Map<string, ArtifactItem[]>();

  /**
   * Creates a workspace that is closed and has no artifact.
   *
   * @see {@link SfRunner}
   */
  constructor() {
    this.#isOpen = false;
    this.#activeArtifactId = null;
    this.#activeVersion = 0;
    this.#activeViewMode = "Preview";
  }

  /**
   * The artifact version that is shown now, or `null` when there is none.
   *
   * @type {ArtifactItem | null}
   * @see {@link SfRunner}
   */
  get currentArtifact(): ArtifactItem | null {
    if (!this.#activeArtifactId) return null;
    const list = this.#versionsByArtifact.get(this.#activeArtifactId);
    if (!list) return null;
    return list.find((v) => v.version === this.#activeVersion) ?? list.at(-1) ?? null;
  }

  /**
   * Lists the versions of an artifact.
   *
   * @param {string} [artifactId] The artifact. The one that is shown is used when it is left out.
   * @returns {ArtifactItem[]} The versions, oldest first.
   * @see {@link SfRunner}
   */
  getVersionHistory(artifactId: string | null = this.#activeArtifactId): ArtifactItem[] {
    const list = artifactId ? this.#versionsByArtifact.get(artifactId) : undefined;
    return list ? [...list] : [];
  }

  /**
   * Adds a new version of an artifact, or the first version of a new one, and shows it.
   *
   * @param {string} artifactId The id of the artifact.
   * @param {string} title The title.
   * @param {string} artifactType The type.
   * @param {unknown} contentPayload The content.
   * @returns {ArtifactItem} The new version.
   * @throws {TypeError} When `artifactId` is empty.
   * @see {@link SfRunner}
   */
  openOrUpdateArtifact(artifactId: string, title: string, artifactType: string, contentPayload: unknown): ArtifactItem {
    if (!artifactId) throw new TypeError("artifactId is required.");
    let list = this.#versionsByArtifact.get(artifactId);
    if (!list) {
      list = [];
      this.#versionsByArtifact.set(artifactId, list);
    }
    const nextVersion = list.length + 1;
    const item = new ArtifactItem({
      id: artifactId,
      title,
      type: artifactType,
      version: nextVersion,
      contentPayload,
    });
    list.push(item);
    this.#activeArtifactId = artifactId;
    this.#activeVersion = nextVersion;
    this.#isOpen = true;
    return item;
  }

  /**
   * Shows another version of the artifact that is open. A version that does not exist is ignored.
   *
   * @param {number} version The version number.
   * @see {@link SfRunner}
   */
  selectVersion(version: number) {
    const list = this.#activeArtifactId ? this.#versionsByArtifact.get(this.#activeArtifactId) : undefined;
    if (!list) return;
    if (list.some((v) => v.version === version)) {
      this.#activeVersion = version;
    }
  }

  /**
   * Changes how the artifact is shown. A mode that is not in `ARTIFACT_VIEW_MODES` is ignored.
   *
   * @param {"Preview" | "Diff" | "Source"} mode The mode.
   * @see {@link SfRunner}
   */
  switchViewMode(mode: ArtifactViewMode | string) {
    if ((ARTIFACT_VIEW_MODES as readonly string[]).includes(mode)) {
      this.#activeViewMode = mode as ArtifactViewMode;
    }
  }

  /**
   * Returns the content of the version that is shown, as JSON text.
   *
   * @returns {string} The JSON, or an empty text when there is none.
   * @see {@link SfRunner}
   */
  getSourceJson() {
    const current = this.currentArtifact;
    return current ? JSON.stringify(current.contentPayload) : "";
  }

  /**
   * Compares the version that is shown with an earlier one.
   *
   * @param {number} [baseVersion] The version to compare with. The one before the current is used
   * when it is left out.
   * @returns {ChangeReviewViewModel | null} A review of kind `JsonOrCode` with the difference, or
   * `null` when there is no artifact.
   * @see {@link SfRunner}
   */
  buildVersionDiff(baseVersion: number | undefined = undefined): ChangeReviewViewModel | null {
    const list = this.#activeArtifactId ? this.#versionsByArtifact.get(this.#activeArtifactId) : undefined;
    if (!list || list.length === 0) return null;
    const current = list.find((v) => v.version === this.#activeVersion) ?? list[list.length - 1];
    const prevVer = baseVersion ?? Math.max(1, current.version - 1);
    const previous = list.find((v) => v.version === prevVer) ?? list[0];
    const oldJson = JSON.stringify(previous.contentPayload);
    const newJson = JSON.stringify(current.contentPayload);
    return new ChangeReviewViewModel({
      kind: "JsonOrCode",
      hunks: [
        new ChangeReviewHunk({
          id: `v${previous.version}-to-v${current.version}`,
          summary: `v${previous.version} -> v${current.version}`,
          isAccepted: true,
          oldText: oldJson,
          newText: newJson,
        }),
      ],
    });
  }
}
