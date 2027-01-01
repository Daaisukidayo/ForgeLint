import { type RuleSettings } from "../types";
/** Returns the same spelling suggestion for configuration files and inline directives. */
export declare function ruleNameError(rule: string): string | undefined;
/**
 * Validates a set of rule overrides.
 * @throws If a rule name or severity is invalid.
 */
export declare function validateRules(rules?: RuleSettings): void;
//# sourceMappingURL=validateRules.d.ts.map