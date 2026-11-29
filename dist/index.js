"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadedFunctions = exports.fromMetadata = exports.fromNative = exports.fromCustom = exports.checkText = exports.checkScript = exports.LintOutput = exports.defineConfig = exports.ForgeLint = void 0;
const forgescript_1 = require("@tryforge/forgescript");
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const package_json_1 = require("../package.json");
const convert_1 = require("./functions/convert");
const embedded_1 = require("./functions/embedded");
const loaded_1 = require("./functions/loaded");
const script_1 = require("./functions/script");
const text_1 = require("./functions/text");
const structures_1 = require("./structures");
const CODE_KEYS = new Set(["code"]);
/** @returns Every code the client runs: commands, extensions' commands, slash commands and custom functions. */
function codesOf(client) {
    const found = [];
    const add = (data, label, more) => {
        if (typeof data?.code !== "string" || !data.code)
            return;
        found.push({ code: data.code, path: typeof data.path === "string" ? data.path : null, label, ...more });
    };
    const managers = [client.commands, ...(client.options.extensions ?? []).map((ext) => ext.getCommandManager?.())];
    for (const manager of managers) {
        // what its handler loaded. An extension may load them only when it's told to listen to some
        const events = new Set(Object.keys(forgescript_1.EventManager.Loaded?.[manager?.handlerName ?? ""] ?? {}));
        for (const command of manager?.toArray() ?? []) {
            const { type, name } = command.data;
            const data = command.data;
            const matched = type === "messageCreate" && typeof name === "string" && script_1.MATCHING.every((key) => data[key] === undefined);
            add(command.data, `${type} command ${name ?? ""}`.trim(), {
                event: { type, events },
                // a nameless command runs on every message
                name: matched && name
                    ? {
                        name,
                        aliases: command.data.aliases ?? [],
                        caseInsensitive: command.data.nameCaseInsensitive,
                    }
                    : undefined,
            });
        }
    }
    const walk = (value) => {
        if (value instanceof Map)
            for (const inner of value.values())
                walk(inner);
        else if (value) {
            const command = value;
            add(command.options, `slash command ${command.name ?? ""}`.trim());
        }
    };
    walk(client.applicationCommands?.["commands"]);
    const functions = client.functions?.["functions"];
    for (const fn of functions?.values() ?? [])
        add(fn.data, `function $${fn.data.name}`, { custom: true });
    return found;
}
class ForgeLint extends forgescript_1.ForgeExtension {
    options;
    name = "ForgeLint";
    description = package_json_1.description;
    version = package_json_1.version;
    // natives are global, a second client would only warn about overrides
    static loaded = false;
    /** @throws On an unknown rule or setting. */
    constructor(options = {}) {
        super();
        this.options = options;
        (0, structures_1.validateRules)(options.rules);
        if (options.check === false)
            forgescript_1.Logger.warn(`${this.name} | Checks are disabled (check is false)`);
    }
    /** @throws If the client has none. */
    static of(client) {
        return client.getExtension(ForgeLint, true);
    }
    init(client) {
        if (!ForgeLint.loaded) {
            this.load(node_path_1.default.resolve(__dirname, "native"));
            ForgeLint.loaded = true;
        }
        if (this.options.check === false)
            return;
        const login = client.login.bind(client);
        client.login = (token) => {
            const errors = this.report(client);
            if (errors === null && this.options.stopOnError) {
                return Promise.reject(new Error(`${this.name} | Could not check the code (stopOnError is true, the bot won't log in)`));
            }
            if (errors && this.options.stopOnError) {
                return Promise.reject(new Error(`${this.name} | Found ${(0, text_1.plural)(errors, "error")} (stopOnError is true, the bot won't log in)`));
            }
            return login(token);
        };
    }
    /**
     * Lints every command, slash command and custom function the client has.
     * @returns A report per file, or per code without one. Positions are the file's when the code is found in it.
     */
    check(client) {
        const registry = new structures_1.FunctionRegistry((0, loaded_1.loadedFunctions)().functions);
        // with their code, for what they read
        for (const fn of client.functions?.["functions"]?.values() ?? [])
            registry.add((0, convert_1.fromCustom)(fn.data, "loaded"), true);
        const linter = new structures_1.Linter(registry, this.options.rules, undefined, loaded_1.forgeVersion);
        const files = new Map();
        const reports = new Map();
        // two commands with the same code in one file get one literal each
        const used = new Set();
        const codes = codesOf(client);
        const commands = codes.flatMap(({ name }) => (name ? [name] : []));
        const paths = codes.map(({ path: file }) => (file ? node_path_1.default.resolve(file) : null));
        const literals = [];
        // exact ones for every code first: a literal of only `${...}` fits any code
        for (const exact of [true, false]) {
            for (const [i, { code, event, name }] of codes.entries()) {
                const full = paths[i];
                if (literals[i] || !full)
                    continue;
                // two commands can get the same code: the `name` and `type` in the file tell them apart
                const same = (candidate) => 
                // a key spread from elsewhere can hide the name on either side
                (!candidate.name || !name || candidate.name.name === name.name) &&
                    (!candidate.event || candidate.event.name === event?.type);
                const fits = (candidate) => same(candidate) && (exact ? candidate.code === code : !!(0, embedded_1.mapOf)(candidate, code));
                literals[i] = this.read(files, full)?.codes.find((candidate) => !used.has(candidate) && fits(candidate));
                if (literals[i])
                    used.add(literals[i]);
            }
        }
        for (const [i, { code, label, event, name, custom }] of codes.entries()) {
            const full = paths[i];
            const source = full ? this.read(files, full) : null;
            const literal = literals[i];
            // with what the bot got in place of each `${...}`
            const mapped = literal ? (0, embedded_1.mapOf)(literal, code) : undefined;
            const embedded = literal && { ...literal, code, map: mapped.map };
            const key = embedded ? full : label;
            const report = reports.get(key) ?? {
                path: full ?? "",
                file: embedded ? node_path_1.default.relative(process.cwd(), full).split(node_path_1.default.sep).join("/") : label,
                problems: [],
                codes: 0,
            };
            const starts = embedded ? (0, text_1.lineStarts)(source.text) : [0];
            const found = event && linter.lintEvent(event.type, event.events);
            if (found) {
                // the `type` in the file, else where the code starts
                const start = embedded?.event?.start ?? embedded?.map[0] ?? 0;
                report.problems.push({ ...found, start, end: embedded?.event?.end ?? start, ...(0, text_1.locate)(starts, start) });
            }
            const duplicate = name && linter.lintDuplicate(name, commands);
            if (duplicate) {
                // the `name` in the file, else where the code starts
                const start = embedded?.name?.start ?? embedded?.map[0] ?? 0;
                report.problems.push({
                    ...duplicate,
                    start,
                    end: embedded?.name?.end ?? start,
                    ...(0, text_1.locate)(starts, start),
                });
            }
            // not in a file: can't tell if it was a JS string
            const problems = linter.lint(code, embedded?.escapedBracket ?? "\\] (\\\\] in a JS string)", custom, undefined, mapped?.holes);
            report.problems.push(...(embedded ? (0, embedded_1.problemsInFile)(problems, embedded, starts) : problems));
            report.codes++;
            reports.set(key, report);
        }
        return [...reports.values()];
    }
    /** @returns A file's codes, read once. */
    read(files, file) {
        if (!files.has(file)) {
            let codes = null;
            try {
                const text = (0, node_fs_1.readFileSync)(file, "utf8");
                codes = { text, codes: (0, script_1.scanScript)(text, CODE_KEYS).literals.map((literal) => (0, embedded_1.cook)(text, literal)) };
            }
            catch {
                // no file: positions stay the code's
            }
            files.set(file, codes);
        }
        return files.get(file);
    }
    /** @returns How many errors it found, `null` when it couldn't check. */
    report(client) {
        const reporter = new structures_1.Reporter();
        try {
            return reporter.print(this.check(client), (0, loaded_1.loadedFunctions)().functions.length);
        }
        catch (error) {
            forgescript_1.Logger.error(`${this.name} | Could not check the code`, error);
            return null;
        }
    }
}
exports.ForgeLint = ForgeLint;
/** For editor autocomplete: `module.exports = defineConfig({ ... })`. */
const defineConfig = (config) => config;
exports.defineConfig = defineConfig;
__exportStar(require("./structures"), exports);
__exportStar(require("./types"), exports);
var output_1 = require("./properties/output");
Object.defineProperty(exports, "LintOutput", { enumerable: true, get: function () { return output_1.LintOutput; } });
var check_1 = require("./functions/check");
Object.defineProperty(exports, "checkScript", { enumerable: true, get: function () { return check_1.checkScript; } });
Object.defineProperty(exports, "checkText", { enumerable: true, get: function () { return check_1.checkText; } });
var convert_2 = require("./functions/convert");
Object.defineProperty(exports, "fromCustom", { enumerable: true, get: function () { return convert_2.fromCustom; } });
Object.defineProperty(exports, "fromNative", { enumerable: true, get: function () { return convert_2.fromNative; } });
var metadata_1 = require("./functions/metadata");
Object.defineProperty(exports, "fromMetadata", { enumerable: true, get: function () { return metadata_1.fromMetadata; } });
var loaded_2 = require("./functions/loaded");
Object.defineProperty(exports, "loadedFunctions", { enumerable: true, get: function () { return loaded_2.loadedFunctions; } });
//# sourceMappingURL=index.js.map