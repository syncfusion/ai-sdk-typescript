import type { PolicyDecision, PolicyIdentity, ToolAuthorizationRule } from "./policy-types.js";

export function skipRegoSeparators(stripped: string, start: number): number {
  let idx = start;
  while (idx < stripped.length && (/\s/.test(stripped[idx]) || stripped[idx] === ";")) idx++;
  return idx;
}

export function findRegoLineEnd(stripped: string, idx: number): number {
  const nextCr = stripped.indexOf("\r", idx);
  const nextLf = stripped.indexOf("\n", idx);
  return nextCr >= 0 && nextLf >= 0 ? Math.min(nextCr, nextLf) : Math.max(nextCr, nextLf);
}

export function parseRegoDefaultStatement(stmt: string): PolicyDecision {
  const defaultMatch = /^default\s+decision\s*:?=\s*"(approved|denied|requires_user_approval)"\s*;?$/i.exec(stmt);
  if (!defaultMatch) {
    throw new SyntaxError(`Unsupported or unparseable Rego subset statement: '${stmt}'.`);
  }
  return defaultMatch[1].toLowerCase() as PolicyDecision;
}

export function splitRegoBlockBody(body: string, target: PolicyDecision): string[] {
  const lines = body
    .split(/[\r\n;]+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    throw new SyntaxError(`Empty condition block in Rego subset policy for 'decision = "${target}"'.`);
  }
  return lines;
}

export function areAllRegoConditionsTrue(lines: string[], toolName: string, args: RegoArguments, identity: PolicyIdentity | null | undefined): boolean {
  let allTrue = true;
  for (const line of lines) {
    const condResult = evaluateRegoCondition(line, toolName, args, identity);
    if (!condResult) allTrue = false;
  }
  return allTrue;
}

export function satisfiesStatic(policy: ToolAuthorizationRule, identity: PolicyIdentity): boolean {
  if (policy.requiredRoles?.size && ![...policy.requiredRoles].some((role) => identity.roles?.has(role))) return false;
  for (const [claim, value] of Object.entries(policy.requiredClaims ?? {})) {
    if (identity.claims?.[claim] !== value) return false;
  }
  return true;
}

function isValidRegoPath(path: string): boolean {
  return (
    path === "input.toolName" ||
    path === "input.identity.tenantId" ||
    path === "input.identity.userId" ||
    (path.startsWith("input.identity.claims.") && path.length > "input.identity.claims.".length) ||
    (path.startsWith("input.arguments.") && path.length > "input.arguments.".length) ||
    (path.startsWith("input.input.") && path.length > "input.input.".length)
  );
}

export function stripRegoComments(text: string): string {
  let out = "";
  let inQuote = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      out += ch;
      if (ch === inQuote && text[i - 1] !== "\\") inQuote = "";
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
      out += ch;
    } else if (ch === "#") {
      while (i < text.length && text[i] !== "\n" && text[i] !== "\r") i++;
      if (i < text.length) out += text[i];
    } else {
      out += ch;
    }
  }
  return out;
}

export function findMatchingCloseBrace(text: string, openIndex: number): number {
  let inQuote = "";
  for (let i = openIndex + 1; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      if (ch === inQuote && text[i - 1] !== "\\") inQuote = "";
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === "{") {
      throw new SyntaxError("Nested '{' is not supported in the Rego subset grammar.");
    } else if (ch === "}") {
      return i;
    }
  }
  return -1;
}

function resolveRegoPath(path: string, toolName: string, args: unknown, identity: PolicyIdentity | null | undefined): unknown {
  if (path === "input.toolName") return toolName;
  if (path === "input.identity.tenantId") return identity?.tenantId;
  if (path === "input.identity.userId") return identity?.userId;
  if (path.startsWith("input.identity.claims.")) return identity?.claims?.[path.slice("input.identity.claims.".length)];
  const argPrefix = path.startsWith("input.arguments.") ? "input.arguments." : path.startsWith("input.input.") ? "input.input." : null;
  if (argPrefix && args && typeof args === "object") {
    const val = (args as Record<string, unknown>)[path.slice(argPrefix.length)];
    return val !== undefined ? String(val) : undefined;
  }
  return undefined;
}

export function evaluateRegoCondition(expr: string, toolName: string, args: unknown, identity: PolicyIdentity | null | undefined): boolean {
  const roleMatch = /^(not\s+)?input\.identity\.roles\[\s*"([^"]+)"\s*\]$/.exec(expr);
  if (roleMatch) {
    const hasRole = Boolean(identity?.roles?.has(roleMatch[2]));
    return roleMatch[1] ? !hasRole : hasRole;
  }
  const cmp = /^([A-Za-z0-9_.]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(expr);
  if (!cmp) {
    throw new SyntaxError(`Unparseable Rego subset condition line: '${expr}'.`);
  }
  const leftPath = cmp[1];
  if (!isValidRegoPath(leftPath)) {
    throw new SyntaxError(`Unsupported Rego subset path '${leftPath}' in condition: '${expr}'.`);
  }
  const left = resolveRegoPath(leftPath, toolName, args, identity);
  const op = cmp[2];
  const rawRight = cmp[3].trim();
  const right = resolveRegoRightOperand(rawRight, expr, toolName, args, identity);
  return compareRegoValues(left, op, right);
}

type RegoValue = ReturnType<typeof resolveRegoPath>;
type RegoArguments = Parameters<typeof resolveRegoPath>[2];

function resolveRegoRightOperand(rawRight: string, expr: string, toolName: string, args: RegoArguments, identity: PolicyIdentity | null | undefined): RegoValue {
  let right: RegoValue;
  if (
    (rawRight.startsWith('"') && rawRight.endsWith('"') && rawRight.length >= 2) ||
    (rawRight.startsWith("'") && rawRight.endsWith("'") && rawRight.length >= 2)
  ) {
    right = rawRight.slice(1, -1);
  } else if (rawRight.startsWith("input.")) {
    if (!isValidRegoPath(rawRight)) {
      throw new SyntaxError(`Unsupported Rego subset path '${rawRight}' in condition: '${expr}'.`);
    }
    right = resolveRegoPath(rawRight, toolName, args, identity);
  } else if (rawRight === "true" || rawRight === "false" || !Number.isNaN(Number(rawRight))) {
    right = rawRight;
  } else {
    throw new SyntaxError(`Unsupported Rego subset right-hand operand '${rawRight}' in condition: '${expr}'.`);
  }
  return right;
}

function compareRegoValues(left: RegoValue, op: string, right: RegoValue): boolean {
  const lNum = Number(left);
  const rNum = Number(right);
  if (left !== undefined && right !== undefined && !Number.isNaN(lNum) && !Number.isNaN(rNum)) {
    if (op === "==") return Math.abs(lNum - rNum) < 1e-9;
    if (op === "!=") return Math.abs(lNum - rNum) >= 1e-9;
    if (op === ">") return lNum > rNum;
    if (op === ">=") return lNum >= rNum;
    if (op === "<") return lNum < rNum;
    if (op === "<=") return lNum <= rNum;
  }
  if (op === "==") return String(left) === String(right);
  if (op === "!=") return String(left) !== String(right);
  return false;
}
