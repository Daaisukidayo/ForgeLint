import { validateRules } from "../functions/validateRules";
import { type IProblem, Rule, type RuleSettings, Severity } from "../types";
import type { FunctionRegistry } from "./FunctionRegistry";
import { type IParsed } from "./Parser";
export { validateRules };
/** The default severity for each linting rule. */
export declare const DefaultSeverities: Record<Rule, Severity>;
/** Checks ForgeScript code and command events against the configured rules. */
export declare class Linter {
    readonly registry: FunctionRegistry;
    private readonly rules;
    private readonly events?;
    private readonly version?;
    /**
     * Creates a linter for the supplied function registry.
     * @param events Valid command events. Omit this set to skip event validation.
     * @param version Installed ForgeScript version. Defaults to the latest supported behavior.
     * @throws If a rule name or severity is invalid.
     */
    constructor(registry: FunctionRegistry, rules?: RuleSettings, events?: ReadonlySet<string> | undefined, version?: string | undefined);
    /**
     * Checks a command event against its manager's registered events.
     * @param code Command body containing any inline directives.
     * @returns An unpositioned problem or `null` when the event requires no diagnostic.
     */
    lintEvent(type: string, events?: ReadonlySet<string> | undefined, code?: string): Pick<IProblem, "rule" | "severity" | "message"> | null;
    /**
     * Checks a ForgeScript code block.
     * @param escaped Escape sequence to suggest for literal closing brackets.
     * @param custom Whether the block is a custom function body.
     * @param parsed Optional parse result from the same registry.
     * @returns Problems in source order.
     */
    lint(code: string, escaped?: string, custom?: boolean, parsed?: IParsed): IProblem[];
    /** A directive active at the end of the block also applies to the command event. */
    private disables;
    /** Returns the configured or default severity, or `null` for disabled rules. */
    private severityOf;
    /** Applies the semantic checks for a single call. */
    private check;
}
//# sourceMappingURL=Linter.d.ts.map