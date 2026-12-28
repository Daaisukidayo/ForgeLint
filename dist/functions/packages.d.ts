import { FunctionRegistry } from "../structures/FunctionRegistry";
import { type ArgTypes } from "./convert";
export declare const FORGESCRIPT = "@tryforge/forgescript";
/** Detects access to the calling context in modules that use the conventional `ctx` parameter name. */
export declare const CALLER: RegExp;
/**
 * Searches parent directories for a package under `node_modules`.
 * @returns The package directory or `null` for missing or invalid package names.
 */
export declare function findPackage(name: string, from: string): string | null;
/** Returns the nearest directory containing `package.json`, falling back to the starting directory. */
export declare function projectRoot(from: string): string;
/** Checks whether Node.js treats JavaScript files in this directory as ES modules. */
export declare const isModule: (dir: string) => boolean;
/** Discovers project dependencies that declare ForgeScript as a dependency. */
export declare function extensionsOf(root: string): string[];
/** Checks whether any module in the directory accesses the calling context. */
export declare const touchesCaller: (dir: string) => boolean;
/**
 * Registers native functions without initializing the extension.
 * @param argTypes Argument types from the project's ForgeScript installation.
 * @param opaque Whether the functions may access the caller's variables.
 */
export declare function loadNatives(dir: string, source: string, registry: FunctionRegistry, argTypes?: ArgTypes, opaque?: boolean): string[];
/** Collects event names from exported handlers without registering listeners. */
export declare function loadEvents(dir: string, events: Set<string>): string[];
/** Loads custom function definitions from individual exports, arrays and `ForgeFunction` instances. */
export declare function loadCustomFunctions(dir: string, source: string, registry: FunctionRegistry, argTypes?: ArgTypes): string[];
//# sourceMappingURL=packages.d.ts.map