"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ForgeLint = void 0;
const forgescript_1 = require("@tryforge/forgescript");
const node_path_1 = __importDefault(require("node:path"));
const package_json_1 = require("../../package.json");
const convert_1 = require("../functions/convert");
const embedded_1 = require("../functions/embedded");
const loadedFunctions_1 = require("../functions/loadedFunctions");
const matchClientCode_1 = require("../functions/matchClientCode");
const validateRules_1 = require("../functions/validateRules");
const text_1 = require("../utils/text");
const FunctionRegistry_1 = require("./FunctionRegistry");
const Linter_1 = require("./Linter");
const Parser_1 = require("./Parser");
const Reporter_1 = require("./Reporter");
/**
 * Checks registered commands, slash commands and custom functions before the client logs in.
 * @example
 * ```ts
 * const lint = new ForgeLint({ stopOnError: true })
 * ```
 */
class ForgeLint extends forgescript_1.ForgeExtension {
    options;
    name = "ForgeLint";
    description = package_json_1.description;
    version = package_json_1.version;
    // ForgeScript registers native functions globally across clients
    static loaded = false;
    /** @throws If a rule name or severity is invalid. */
    constructor(options = {}) {
        super();
        this.options = options;
        (0, validateRules_1.validateRules)(options.rules);
        if (options.check === false)
            forgescript_1.Logger.warn(`[${this.name}] Automatic linting is disabled`);
    }
    /**
     * Returns the ForgeLint extension registered on the client.
     * @param client The client to inspect.
     * @throws If ForgeLint is not registered on the client.
     */
    static of(client) {
        return client.getExtension(ForgeLint, true);
    }
    /** Registers the native functions and enables automatic linting when configured. */
    init(client) {
        if (!ForgeLint.loaded) {
            this.load(node_path_1.default.join(__dirname, "..", "native"));
            ForgeLint.loaded = true;
        }
        if (this.options.check === false)
            return;
        const login = client.login.bind(client);
        client.login = (token) => {
            const errors = this.report(client);
            if (errors === null && this.options.stopOnError) {
                return Promise.reject(new Error(`[${this.name}] Login blocked because linting failed`));
            }
            if (errors && this.options.stopOnError) {
                return Promise.reject(new Error(`[${this.name}] Login blocked due to ${(0, text_1.plural)(errors, "linting error")}`));
            }
            return login(token);
        };
    }
    /**
     * Checks the registered commands, slash commands and custom functions.
     * @param client The client whose code to check.
     * @returns Reports grouped by source file or by command label for generated code.
     */
    check(client) {
        const registry = new FunctionRegistry_1.FunctionRegistry((0, loadedFunctions_1.loadedFunctions)().functions);
        // Include custom function bodies to track variable usage
        for (const fn of client.functions?.["functions"]?.values() ?? [])
            registry.add((0, convert_1.fromCustom)(fn.data, "loaded"), true);
        const linter = new Linter_1.Linter(registry, this.options.rules, undefined, loadedFunctions_1.forgeVersion);
        const reports = new Map();
        for (const { code, path: full, label, event, custom, embedded, source } of (0, matchClientCode_1.matchClientCode)(client)) {
            // A command label may appear in multiple files
            const key = embedded ? full : `${full ?? ""}#${label}`;
            const file = full && node_path_1.default.relative(process.cwd(), full).split(node_path_1.default.sep).join("/");
            const report = reports.get(key) ?? {
                path: full ?? "",
                file: embedded ? file : file ? `${label} (${file})` : label,
                problems: [],
                codes: 0,
            };
            const starts = source?.starts ?? [0];
            const found = event && linter.lintEvent(event.type, event.events, code);
            if (found) {
                // Use the start of the command body if its event has no source location
                const start = embedded?.event?.start ?? embedded?.map[0] ?? 0;
                report.problems.push({ ...found, start, end: embedded?.event?.end ?? start, ...(0, text_1.locate)(starts, start) });
            }
            // For generated code, suggest both literal and JavaScript escape sequences
            const escaped = embedded?.escapedBracket ?? "\\] (\\\\] in a JS string)";
            const parsed = Parser_1.Parser.parse(code, registry, escaped);
            const problems = linter.lint(code, escaped, custom, parsed);
            report.problems.push(...(embedded && source
                ? (0, embedded_1.problemsInFile)(problems, embedded, starts, source.text, parsed.tail)
                : problems));
            report.codes++;
            reports.set(key, report);
        }
        return [...reports.values()];
    }
    /** Prints the reports and returns the error count, or `null` if linting failed. */
    report(client) {
        const reporter = new Reporter_1.Reporter();
        try {
            return reporter.print(this.check(client), (0, loadedFunctions_1.loadedFunctions)().functions.length);
        }
        catch (error) {
            forgescript_1.Logger.error(`[${this.name}] Failed to lint registered commands and functions`, error);
            return null;
        }
    }
}
exports.ForgeLint = ForgeLint;
//# sourceMappingURL=ForgeLint.js.map