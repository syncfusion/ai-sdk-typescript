import type { RunRecord } from "@syncfusion/ai-contract";
import type { RunScore, ScorerContext } from "./eval-types.js";

/**
 * A component of an A2UI surface. Both spellings of the type are read.
 */
interface A2UiComponentLike {
  componentType?: string;
  component?: string;
}

/**
 * The parts of an A2UI surface that the palette check reads.
 */
interface A2UiSurfaceLike {
  components?: A2UiComponentLike[];
  messages?: Array<{ updateComponents?: { components?: A2UiComponentLike[] } } | null>;
}

/**
 * A scorer that checks that the interfaces an agent made use only approved components, and contain
 * no script tag.
 *
 * @example
 * ```ts
 * import { SfRunner } from "@syncfusion/ai-core";
 * import { A2UiPaletteComplianceScorer } from "@syncfusion/ai-diagnostics";
 *
 * const model = { complete: async () => ({ text: "Rome." }) };
 * const { record } = await new SfRunner({ model }).generate("Capital of Italy?");
 *
 * const result = new A2UiPaletteComplianceScorer().score(record);
 * console.log(result.passed, result.score); // true 1
 * ```
 *
 * @see {@link EVAL_PACKS}
 */
export class A2UiPaletteComplianceScorer {
  /**
   * The id this scorer reports its score under.
   *
   * @see {@link A2UiPaletteComplianceScorer}
   */
  scorerId: string;
  /**
   * The components that are approved by default: grids, spreadsheet, charts, Gantt, scheduler,
   * Kanban, card, button and badge.
   *
   * @type {Set<string>}
   * @see {@link A2UiPaletteComplianceScorer}
   */
  static DEFAULT_APPROVED_PALETTE = new Set([
    "SfGrid",
    "SfDataGrid",
    "SfSpreadsheet",
    "SfChart",
    "SfAccumulationChart",
    "SfGantt",
    "SfScheduler",
    "SfKanban",
    "SfCard",
    "SfButton",
    "SfBadge",
    "SfNumericTextBox",
    "SfDropDownList",
    "SfTextBox",
    "SfCheckBox",
    "SfSwitch",
    "Text",
    "Image",
    "Icon",
    "Video",
    "AudioPlayer",
    "Row",
    "Column",
    "List",
    "Card",
    "Tabs",
    "Modal",
    "Divider",
    "Button",
    "TextField",
    "CheckBox",
    "ChoicePicker",
    "Slider",
    "DateTimeInput",
    "SyncfusionDataGrid",
    "SyncfusionTreeGrid",
    "SyncfusionChart",
    "Syncfusion3DChart",
    "SyncfusionHeatMap",
    "SyncfusionMaps",
    "SyncfusionScheduler",
    "SyncfusionGanttChart",
    "SyncfusionCalendar",
    "SyncfusionDatePicker",
    "SyncfusionDateRangePicker",
    "SyncfusionDateTimePicker",
    "SyncfusionTimePicker",
    "SyncfusionButton",
    "SyncfusionDropDownButton",
    "SyncfusionSplitButton",
    "SyncfusionProgressButton",
    "SyncfusionSpeedDial",
    "SyncfusionFloatingActionButton",
    "SyncfusionChipList",
    "SyncfusionCheckBox",
    "SyncfusionRadioButton",
    "SyncfusionSwitch",
    "SyncfusionTreeView",
    "SyncfusionBarcodeGenerator",
    "SyncfusionQRCode",
    "SyncfusionDataMatrix",
    "SyncfusionRichTextEditor",
    "SyncfusionPdfViewer",
    "SyncfusionDiagram",
    "SyncfusionKanban",
    "SyncfusionAccordion",
    "SyncfusionBlockEditor",
    "SyncfusionDropDownList",
    "SyncfusionComboBox",
    "SyncfusionMultiSelect",
    "SyncfusionTextBox",
    "SyncfusionTextArea",
    "SyncfusionNumericTextBox",
    "SyncfusionMaskedTextBox",
    "SyncfusionColorPicker",
    "SyncfusionSlider",
    "SyncfusionOTPInput",
    "SyncfusionRating",
    "SyncfusionSignature",
    "SyncfusionSpeechToText",
    "SyncfusionUploader",
    "SyncfusionToast",
    "SyncfusionMessage",
    "SyncfusionBadge",
    "SyncfusionSpinner",
    "SyncfusionSkeleton",
    "SyncfusionAvatar",
    "SyncfusionListView",
    "SyncfusionCard",
    "SyncfusionAppBar",
    "SyncfusionTabs",
    "SyncfusionStepper",
    "SyncfusionToolbar",
    "SyncfusionMenu",
    "SyncfusionBreadcrumb",
    "SyncfusionSpreadsheet",
    "SyncfusionInPlaceEditor",
    "SyncfusionQueryBuilder",
    "SyncfusionPager",
    "SyncfusionDocumentEditorContainer",
    // MAUI-specific registered wire names (Syncfusion.Maui.A2UI)
    "SyncfusionAutocomplete",
    "SyncfusionAvatarView",
    "SyncfusionBadgeView",
    "SyncfusionBusyIndicator",
    "SyncfusionCardLayout",
    "SyncfusionCardView",
    "SyncfusionCarousel",
    "SyncfusionCartesianChart",
    "SyncfusionChipGroup",
    "SyncfusionCircularProgressBar",
    "SyncfusionDataForm",
    "SyncfusionDateTimeRangeSelector",
    "SyncfusionDateTimeRangeSlider",
    "SyncfusionDateTimeSlider",
    "SyncfusionDigitalGauge",
    "SyncfusionEffectsView",
    "SyncfusionImageEditor",
    "SyncfusionLinearGauge",
    "SyncfusionLinearProgressBar",
    "SyncfusionMaskedEntry",
    "SyncfusionNavigationDrawer",
    "SyncfusionNumericEntry",
    "SyncfusionPicker",
    "SyncfusionPieChart",
    "SyncfusionPopup",
    "SyncfusionRadialGauge",
    "SyncfusionRangeSelector",
    "SyncfusionRangeSlider",
    "SyncfusionRotator",
    "SyncfusionSegmented",
    "SyncfusionShimmer",
    "SyncfusionStepProgressBar",
    "SyncfusionTabView",
    "SyncfusionTextInputLayout",
    "SyncfusionTreeMap",
  ]);

  /**
   * Creates the scorer.
   *
   * @see {@link A2UiPaletteComplianceScorer}
   */
  constructor() {
    this.scorerId = "A2UiPaletteComplianceScorer";
  }

  /**
   * Scores a run.
   *
   * @param {object} produced The run to check.
   * @param {{allowedA2UiComponents?: string[]}} [context] The approved components. The default list
   * is used when it is left out.
   * @returns {{scorerId: string, passed: boolean, score: number, reason: string | null}} The
   * result.
   * @see {@link A2UiPaletteComplianceScorer}
   * @see {@link ScorerContext}
   * @see {@link RunScore}
   */
  score(produced: RunRecord, context: ScorerContext = {}): RunScore {
    const serialized = JSON.stringify(produced);
    if (/<script/i.test(serialized)) {
      return { scorerId: this.scorerId, passed: false, score: 0.0, reason: "Raw <script> tag detected in run payload." };
    }
    const palette = context.allowedA2UiComponents
      ? new Set<string>(context.allowedA2UiComponents)
      : A2UiPaletteComplianceScorer.DEFAULT_APPROVED_PALETTE;
    const failure = checkComponentsAttribute(this.scorerId, produced, palette) ?? checkUiDefinitions(this.scorerId, produced, palette);
    return failure ?? { scorerId: this.scorerId, passed: true, score: 1.0, reason: null };
  }
}

// The failing score for a component in the sf.ai.a2ui.components attribute, or null when all pass.
function checkComponentsAttribute(scorerId: string, produced: RunRecord, palette: ReadonlySet<string>): RunScore | null {
  const compsCsv = produced.attributes?.["sf.ai.a2ui.components"];
  if (compsCsv) {
    for (const comp of String(compsCsv).split(",").map((s) => s.trim()).filter(Boolean)) {
      if (!palette.has(comp)) {
        return { scorerId, passed: false, score: 0.0, reason: `Disallowed A2UI component '${comp}' is not in approved palette.` };
      }
    }
  }
  return null;
}

// The failing score for a component in the run's uiDefinitions, or null when all pass.
function checkUiDefinitions(scorerId: string, produced: RunRecord, palette: ReadonlySet<string>): RunScore | null {
  for (const definition of produced.uiDefinitions ?? []) {
    const failure = checkSurface(scorerId, definition as unknown as A2UiSurfaceLike, palette);
    if (failure) return failure;
  }
  return null;
}

// The failing score for a component of one surface, or null when all pass.
function checkSurface(scorerId: string, surface: A2UiSurfaceLike, palette: ReadonlySet<string>): RunScore | null {
  for (const comp of surface.components ?? []) {
    const compType = comp?.componentType ?? comp?.component;
    if (compType && !palette.has(compType)) {
      return { scorerId, passed: false, score: 0.0, reason: `Disallowed A2UI component '${compType}' in uiDefinitions.` };
    }
  }
  for (const msg of surface.messages ?? []) {
    for (const comp of msg?.updateComponents?.components ?? []) {
      const compType = comp?.componentType ?? comp?.component;
      if (compType && !palette.has(compType)) {
        return { scorerId, passed: false, score: 0.0, reason: `Disallowed A2UI component '${compType}' in uiDefinitions.` };
      }
    }
  }
  return null;
}
