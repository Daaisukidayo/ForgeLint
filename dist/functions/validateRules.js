"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ruleNameError = ruleNameError;
exports.validateRules = validateRules;
const types_1 = require("../types");
const text_1 = require("../utils/text");
const RULES = Object.values(types_1.Rule);
/** Returns the same spelling suggestion for configuration files and inline directives. */
function ruleNameError(rule) {
    if (RULES.includes(rule))
        return;
    const guess = (0, text_1.closest)(rule, RULES);
    return `Unknown rule with name ${rule}${guess ? ` (did you mean ${guess}?)` : ""}`;
}
/**
 * Validates a set of rule overrides.
 * @throws If a rule name or severity is invalid.
 */
function validateRules(rules = {}) {
    const settings = [...Object.values(types_1.Severity), "off"];
    for (const [rule, setting] of Object.entries(rules ?? {})) {
        const error = ruleNameError(rule);
        if (error)
            throw new Error(error);
        if (!settings.includes(setting)) {
            throw new Error(`Rule ${rule} must be one of ${settings.join(", ")} (got ${JSON.stringify(setting)})`);
        }
    }
}
//# sourceMappingURL=validateRules.js.map