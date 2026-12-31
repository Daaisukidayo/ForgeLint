import type { IField, IFinding } from "../structures/Parser";
import { type Values } from "./values";
/**
 * Reports the first invalid expression or any whitespace that affects comparison.
 * @param required Whether an empty condition is invalid.
 * @param values The possible values in the enclosing block.
 */
export declare function conditionProblems(code: string, field: IField, required: boolean, values: Values, version?: string): IFinding[];
//# sourceMappingURL=conditions.d.ts.map