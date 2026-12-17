/** Splits a model reply into text and A2UI messages. */
/**
 * Separates the text of an agent's reply from the interface (A2UI JSON) that it carries, and reads
 * a partly received interface.
 *
 * @example
 * ```js
 * const { cleanProse, extractedJson } = A2UiReplySplitter.splitReply(replyText);
 * ```
 *
 * @see {@link SfRunner}
 */
export class A2UiReplySplitter {
  /**
   * Splits a reply into the text for the person and the A2UI JSON.
   *
   * The JSON is read from an `<a2ui-json>` tag or from a fenced JSON block that holds a list of
   * objects.
   *
   * @param {string} text The reply.
   * @returns {{cleanProse: string, extractedJson: string | null}} The text without the JSON, and
   * the JSON, or `null` when there is none.
   * @see {@link SfRunner}
   */
  static splitReply(text: string | null | undefined): { cleanProse: string; extractedJson: string | null } {
    if (!text) return { cleanProse: "", extractedJson: null };
    const s = String(text);
    const tagMatch = /<a2ui-json>\s*([\s\S]*?)\s*<\/a2ui-json>/i.exec(s);
    if (tagMatch) {
      return {
        cleanProse: s.replace(/<a2ui-json>\s*[\s\S]*?\s*<\/a2ui-json>/gi, "").trim(),
        extractedJson: tagMatch[1].trim(),
      };
    }
    const fenceMatch = /```(?:json)?\s*(\[\s*\{[\s\S]*?\}\s*\])\s*```/i.exec(s);
    if (fenceMatch) {
      return {
        cleanProse: s.replace(/```(?:json)?\s*\[\s*\{[\s\S]*?\}\s*\]\s*```/gi, "").trim(),
        extractedJson: fenceMatch[1].trim(),
      };
    }
    return { cleanProse: s.trim(), extractedJson: null };
  }

  /**
   * Finds the components that are complete in an A2UI message that is still arriving, so they can
   * be drawn before the rest comes.
   *
   * @param {string} partialJson The JSON received so far.
   * @returns {string[]} The complete component objects as JSON text, in order.
   * @see {@link SfRunner}
   * @internal
   */
  static extractCompletedComponentObjects(partialJson: string | null | undefined): string[] {
    const results: string[] = [];
    if (!partialJson) return results;
    const s = String(partialJson);
    const compIdx = s.indexOf('"components"');
    if (compIdx < 0) return results;
    const arrStart = s.indexOf("[", compIdx);
    if (arrStart < 0) return results;

    let depth = 0;
    let objStart = -1;
    let inString = false;
    let escaped = false;
    for (let i = arrStart + 1; i < s.length; i++) {
      const ch = s[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") {
        if (depth === 0) objStart = i;
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0 && objStart >= 0) {
          results.push(s.slice(objStart, i + 1));
          objStart = -1;
        }
      } else if (ch === "]" && depth === 0) {
        break;
      }
    }
    return results;
  }
}
