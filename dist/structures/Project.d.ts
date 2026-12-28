import type { IForgeLintConfig, IProblem } from "../types";
import { FunctionRegistry } from "./FunctionRegistry";
/** Lint results and optional formatting changes for a source file or generated block. */
export interface IFileReport {
    /** The absolute source path, or an empty string for code without a file. */
    path: string;
    /** The display path relative to the project root or a command label. */
    file: string;
    /** Problems with offsets and positions relative to this file or code block. */
    problems: IProblem[];
    /** The number of code blocks checked. */
    codes: number;
    /** The updated file contents, present only when formatting changes the file. */
    formatted?: string;
}
/** Discovers and checks ForgeScript code across a project. */
export declare class Project {
    readonly config: IForgeLintConfig;
    /** Nonfatal warnings from loading extensions and function modules. */
    readonly notes: string[];
    private readonly keys;
    private loaded;
    /** Argument helpers initialized alongside the function registry. */
    private forge;
    /** Available command events. Event validation requires a loaded set of built-in events. */
    private events?;
    /** The version used for compatibility checks. */
    private version?;
    /** The absolute project root. */
    readonly root: string;
    /**
     * Creates a project with the supplied configuration.
     * @param root Base directory for configuration paths. Defaults to the working directory.
     * @throws If the configuration is invalid.
     */
    constructor(config?: IForgeLintConfig, root?: string);
    /** Writes modified files and returns the number of files updated. */
    static write(reports: IFileReport[]): number;
    /**
     * The cached registry of built-in, extension and configured functions.
     * @throws If the project does not have ForgeScript installed.
     */
    get functions(): FunctionRegistry;
    /**
     * Discovers JavaScript and TypeScript source files.
     * @param paths Paths to scan. Defaults to the configured include paths or project root.
     * @returns Sorted, unique absolute file paths.
     * @throws If a requested path does not exist.
     */
    files(paths?: string[]): string[];
    /**
     * Checks files and computes formatting changes without writing to disk.
     * @param paths Paths to check. Defaults to the configured include paths or project root.
     * @param brackets Whether to escape misplaced closing brackets before reporting problems.
     * @throws If a requested path or the ForgeScript package is missing.
     */
    check(paths?: string[], brackets?: boolean): IFileReport[];
    private scan;
    private codesIn;
    /** Checks whether the file belongs to a configured custom function directory. */
    private inFunctions;
    /** @param top Apply the default exclusions only at the root of each search. */
    private walk;
    /** Matches configured exclusions by file name or project-relative path. */
    private excluded;
    /** Collects loading failures without interrupting the remaining checks. */
    private load;
}
//# sourceMappingURL=Project.d.ts.map