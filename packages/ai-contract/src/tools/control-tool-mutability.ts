/**
 * What a control tool changes: nothing, only the view, the data, or something outside the app.
 *
 * @see {@link ToolDeclaration}
 */
export type ControlToolMutabilityKind = "ReadOnly" | "ViewStateMutation" | "DataMutation" | "ExternalExport";
