import type { ICall, IFinding } from "../structures/Parser";
import { Rule } from "../types";
declare const KINDS: readonly ["disable", "enable", "disable-line", "disable-next-line"];
/** A `$c[forgelint-...]` directive. */
interface IDirective {
    kind: (typeof KINDS)[number];
    /** An omitted rule list applies to every rule. */
    rules: string[] | null;
    /** The offset after the closing bracket. */
    at: number;
    /** The line containing the closing bracket. */
    line: number;
}
/** Collects directives from calls flattened in source order and reports unrecognized names. */
export declare function directivesIn(code: string, calls: ICall[], starts: number[]): {
    directives: IDirective[];
    findings: IFinding[];
};
/** Evaluates matching directives in source order. */
export declare function silenced(rule: Rule, start: number, line: number, directives: IDirective[]): boolean;
export {};
//# sourceMappingURL=directives.d.ts.map