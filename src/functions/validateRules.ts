import { Rule, type RuleSettings, Severity } from "../types"
import { closest } from "../utils/text"

const RULES: string[] = Object.values(Rule)

/** Returns the same spelling suggestion for configuration files and inline directives. */
export function ruleNameError(rule: string) {
    if (RULES.includes(rule)) return
    const guess = closest(rule, RULES)
    return `Unknown rule with name ${rule}${guess ? ` (did you mean ${guess}?)` : ""}`
}

/**
 * Validates a set of rule overrides.
 * @throws If a rule name or severity is invalid.
 */
export function validateRules(rules: RuleSettings = {}) {
    const settings = [...Object.values(Severity), "off"] as string[]

    for (const [rule, setting] of Object.entries(rules ?? {})) {
        const error = ruleNameError(rule)
        if (error) throw new Error(error)
        if (!settings.includes(setting as string)) {
            throw new Error(`Rule ${rule} must be one of ${settings.join(", ")} (got ${JSON.stringify(setting)})`)
        }
    }
}
