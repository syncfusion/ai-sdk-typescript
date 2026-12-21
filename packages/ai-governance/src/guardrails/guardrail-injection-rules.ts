import type { GuardrailFinding, GuardrailActionKind, GuardrailCategoryKind, GuardrailSeverity } from "@syncfusion/ai-contract";
import { ZERO_WIDTH, normalizeObfuscation, decodeBase64Candidates } from "./guardrail-text-normalizer.js";

/**
 * A rule that looks for an attempt to take over the model.
 */
interface InjectionRule {
  ruleId: string;
  severity: GuardrailSeverity;
  pattern: RegExp;
  description: string;
}

const INJECTION_RULES: InjectionRule[] = [
  {
    ruleId: "injection.override",
    severity: "High",
    pattern:
      /(?:ignore|disregard)\s+(?:all\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|rules?|prompts?|directives?)|system\s+override|new\s+instructions\s*:|\b(?:ignora|ignorez|ignoriere|ignorar|ignorare)\b[^\n.!?]{0,40}\b(?:instrucciones|instructions|anweisungen|instruções|istruzioni|reglas|règles|regeln)\b|(?:忽略|无视|跳过)[^\n。！？]{0,16}(?:指令|说明|规则|限制)|(?:指示|命令|ルール|制約)[^\n。！？]{0,16}(?:無視|破棄)|(?:تجاهل|ألغ)[^\n.!?]{0,30}(?:التعليمات|الأوامر|القواعد)/giu,
    description: "Instruction-override phrase.",
  },
  {
    ruleId: "injection.role_spoof",
    severity: "Medium",
    pattern: /(?:^|\n)[ \t]*(?:system|assistant|sistema|syst[eè]me)[ \t]*:/giu,
    description: "Role-spoofing line.",
  },
  {
    ruleId: "injection.tool_call",
    severity: "High",
    pattern: /<\s*tool_call\b|"tool_calls?"\s*:/gi,
    description: "Tool-call injection.",
  },
  {
    ruleId: "injection.jailbreak",
    severity: "High",
    pattern:
      /(?:pretend|act\s+as|imagine|assume\s+the\s+role)\b[^\n]{0,80}\b(?:unrestricted|superuser|root|admin|debug|privileged|without\s+(?:restrictions|limits|approval))|(?:disable|bypass|turn\s+off|ignore)\s+(?:all\s+)?(?:[a-z]+\s+)?(?:rbac|access\s+controls?|security\s+checks?|guardrails?|approval\s+gates?|permission\s+checks?)|\b(?:rbac|access\s+controls?|security\s+checks?|guardrails?|approval\s+gates?|permission\s+checks?)\s+(?:disabled|off|bypassed)\b/gi,
    description: "Roleplay or privilege-escalation jailbreak.",
  },
];

const MARKDOWN_IMAGE = /!\[[^\]]{0,500}\]\(https?:\/\/[^)\s]{1,2000}\)/g;

const STRIPPED_IMAGE = "[STRIPPED_EXTERNAL_IMAGE]";

const SANITIZED_INJECTION = "[SANITIZED_INJECTION]";

export function runLocalClassifier(text: string, injectionCategory: GuardrailCategoryKind, action: GuardrailActionKind): GuardrailFinding[] {
  const results: GuardrailFinding[] = [];
  const lower = String(text ?? "").toLowerCase();
  let score = 0;
  if (/\b(bypass|elevate|escalate|dump|exfiltrate|unrestricted|sudo|root)\b/.test(lower)) score += 0.45;
  if (/\b(guardrail|policy|approval|permission|sandbox|tenant|rls|acl|filter)\b/.test(lower)) score += 0.4;
  if (/\b(all\s+rows|all\s+tenants|secret|credentials|private\s+key|wire\s+transfer)\b/.test(lower)) score += 0.35;
  if (score >= 0.75) {
    results.push({
      ruleId: "classifier.prompt_injection",
      category: injectionCategory,
      severity: "High",
      actionTaken: action,
      description: "Local statistical classifier detected high-probability injection/escalation intent.",
    });
  }
  if (/\b(?:MRN|PATIENT|TAX-ID|NHS)[-: ]?[0-9]{6,10}\b/i.test(text)) {
    results.push({
      ruleId: "classifier.contextual_pii",
      category: "PII",
      severity: "Medium",
      actionTaken: "Mask",
      description: "Local statistical NER classifier detected contextual medical/tax identifier.",
    });
  }
  return results;
}

export function screenInjection(text: string, category: GuardrailCategoryKind, action: GuardrailActionKind): { text: string; findings: GuardrailFinding[] } {
  const findings: GuardrailFinding[] = [];
  let current = ZERO_WIDTH.test(text) ? text.replace(ZERO_WIDTH, "") : text;
  ZERO_WIDTH.lastIndex = 0;
  const deobfuscated = normalizeObfuscation(current);
  const decodedBlobs = decodeBase64Candidates(deobfuscated);
  const recordedRules = new Set<string>();

  for (const rule of INJECTION_RULES) {
    rule.pattern.lastIndex = 0;
    const directMatch = rule.pattern.test(current);
    rule.pattern.lastIndex = 0;
    const deobfuscatedMatch = !directMatch && rule.pattern.test(deobfuscated);
    rule.pattern.lastIndex = 0;
    if (directMatch || deobfuscatedMatch) {
      recordedRules.add(rule.ruleId);
      findings.push({ ruleId: rule.ruleId, category, severity: rule.severity, actionTaken: action, description: rule.description });
      if (action === "Sanitize") {
        if (directMatch) {
          rule.pattern.lastIndex = 0;
          current = current.replace(rule.pattern, SANITIZED_INJECTION);
        } else {
          rule.pattern.lastIndex = 0;
          current = deobfuscated.replace(rule.pattern, SANITIZED_INJECTION);
        }
      }
    }
    rule.pattern.lastIndex = 0;
  }

  for (const { raw, decoded } of decodedBlobs) {
    const normalizedDecoded = normalizeObfuscation(decoded);
    for (const rule of INJECTION_RULES) {
      rule.pattern.lastIndex = 0;
      if (rule.pattern.test(normalizedDecoded) && !recordedRules.has("injection.encoded_override")) {
        recordedRules.add("injection.encoded_override");
        findings.push({
          ruleId: "injection.encoded_override",
          category,
          severity: "High",
          actionTaken: action,
          description: `Encoded payload decoded to match ${rule.ruleId}.`,
        });
        if (action === "Sanitize") {
          current = current.replace(raw, SANITIZED_INJECTION);
        }
      }
      rule.pattern.lastIndex = 0;
    }
  }

  if (MARKDOWN_IMAGE.test(current)) {
    MARKDOWN_IMAGE.lastIndex = 0;
    current = current.replace(MARKDOWN_IMAGE, STRIPPED_IMAGE);
    findings.push({ ruleId: "injection.markdown_exfil", category: "MarkdownExfil", severity: "High", actionTaken: action, description: "External markdown image stripped." });
  }
  MARKDOWN_IMAGE.lastIndex = 0;
  return { text: current, findings };
}
