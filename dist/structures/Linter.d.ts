import { ICommandName, IProblem, Rule, RuleSettings, Severity } from "../types";
import { FunctionRegistry } from "./FunctionRegistry";
import { IParsed } from "./Parser";
export declare const DefaultSeverities: Record<Rule, Severity>;
/** @throws On an unknown rule or setting. */
export declare function validateRules(rules?: RuleSettings): void;
/** Finds problems in ForgeScript code. */
export declare class Linter {
    readonly registry: FunctionRegistry;
    private readonly rules;
    private readonly events?;
    private readonly version?;
    /** What `readsOf` found for each custom function. */
    private readonly reads;
    /** How many times `readsOf` met a function it was already in. */
    private cuts;
    /**
     * @param events What a command's `type` can be. Without them, it isn't checked.
     * @param version ForgeScript's, e.g. `"2.1.0"`, for rules that depend on it. Without it, the newest behavior counts.
     * @throws On an unknown rule or setting.
     */
    constructor(registry: FunctionRegistry, rules?: RuleSettings, events?: ReadonlySet<string> | undefined, version?: string | undefined);
    /**
     * @param events What the command's manager listens to. Defaults to the ones it got. None means unchecked.
     * @returns The problem with a command's `type`, without a position. `null` if it's an event or the rule is off.
     */
    lintEvent(type: string, events?: ReadonlySet<string> | undefined): Pick<IProblem, "rule" | "severity" | "message"> | null;
    /**
     * @param commands Every `messageCreate` command, `command` included.
     * @returns The problem with a `messageCreate` command a message runs together with others, without a position. `null` if there's none or the rule is off.
     */
    lintDuplicate(command: ICommandName, commands: readonly ICommandName[]): Pick<IProblem, "rule" | "severity" | "message"> | null;
    /**
     * @param seen Custom functions on the way here: a function calling itself adds nothing new.
     * @returns The caller's variables a custom function reads with `$get` and the like, the custom functions it calls included.
     * `null` if it can read any: a name built in code, `$eval`, or a function whose code ForgeLint can't see.
     */
    private readsOf;
    /**
     * @param escaped How an escaped `]` is written where the code lives. Defaults to `\]`.
     * @param custom Whether it's a custom function's code. It starts with the caller's variables, which `$get` may read.
     * @param parsed The code already parsed with these functions and `escaped`, to parse it once for the formatter too.
     * @param holes Where the text of each `${...}` is in the code, for code with them filled in. Defaults to each `HOLE`.
     * Problems touching one become one `interpolatedCode` warning there.
     * @returns The problems, in code order.
     */
    lint(code: string, escaped?: string, custom?: boolean, parsed?: IParsed, holes?: [number, number][]): IProblem[];
    /** @returns `null` means off. */
    private severityOf;
    /** @returns What's wrong with a call, syntax aside. */
    private check;
}
//# sourceMappingURL=Linter.d.ts.map