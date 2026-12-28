import type { IField, IFinding } from "../structures/Parser";
/**
 * Reports the first invalid expression or any whitespace that affects comparison.
 * @param required Whether an empty condition is invalid.
 */
export declare function conditionProblems(code: string, field: IField, required: boolean, version?: string): IFinding[];
//# sourceMappingURL=conditions.d.ts.map