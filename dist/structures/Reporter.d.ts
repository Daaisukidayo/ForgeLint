import type { IFileReport } from "./Project";
/** Prints linting problems grouped by file and a summary of the results. */
export declare class Reporter {
    private readonly write;
    private readonly started;
    /** @param write Receives each line of output. Defaults to `console.log`. */
    constructor(write?: (line: string) => void);
    /**
     * Prints the complete lint report.
     * @param functions The number of registered functions.
     * @returns The number of errors reported.
     */
    print(reports: IFileReport[], functions: number, notes?: string[], formatting?: boolean, fixed?: number): number;
    /** Prints the number of files, code blocks and registered functions. */
    start(files: number, codes: number, functions: number): void;
    /** Prints warnings collected while loading project dependencies. */
    notes(notes: string[]): void;
    /**
     * Prints a file with reported problems or pending formatting changes.
     * @param formatting Whether to include formatting status.
     */
    file(report: IFileReport, formatting?: boolean): void;
    /**
     * Prints problem counts and elapsed time.
     * @param formatting Whether to count unformatted files.
     * @param fixed The number of files formatted in place.
     * @returns The total number of errors reported.
     */
    summary(reports: IFileReport[], formatting?: boolean, fixed?: number): number;
}
//# sourceMappingURL=Reporter.d.ts.map