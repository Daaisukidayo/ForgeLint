import { type ForgeClient } from "@tryforge/forgescript";
import { FunctionRegistry } from "../structures/FunctionRegistry";
/** The version of ForgeScript loaded by the client. */
export declare const forgeVersion: string;
/**
 * Returns the registry of functions loaded by ForgeScript and its extensions.
 * The registry is rebuilt when the list of loaded functions changes.
 */
export declare function loadedFunctions(): FunctionRegistry;
/** Returns the rule overrides configured for this client, if available. */
export declare function rulesOf(client: ForgeClient): Partial<Record<"deprecated" | "unknown-function" | "unknown-event" | "glued-name" | "too-few-arguments" | "too-many-arguments" | "missing-brackets" | "unexpected-brackets" | "unclosed-bracket" | "unescaped-bracket" | "stray-bracket" | "modifier-order" | "invalid-argument" | "invalid-condition" | "text-condition" | "condition-spaces" | "misplaced-else" | "unreachable-code" | "misplaced-statement" | "ignored-modifier" | "unused-variable" | "undefined-variable" | "invalid-directive" | "function-case", import("../types").RuleSetting>> | undefined;
//# sourceMappingURL=loadedFunctions.d.ts.map