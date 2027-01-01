"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Values = void 0;
exports.partsOf = partsOf;
const Parser_1 = require("../structures/Parser");
const calls_1 = require("./calls");
const statements_1 = require("./statements");
const variables_1 = require("./variables");
/** Functions whose output is declared as a number by mistake in a supported ForgeScript version. */
const MISTYPED = new Set("$arrayReduce $base $isDirectory $isFile $isSymbolicLink $parseMS $separateNumber $timeout".split(" "));
/** Functions that return one of their arguments. */
const CHOICES = new Set(["$default", "$randomText"]);
/** Functions that change a variable. `$delete` leaves it without a value. */
const CHANGES = new Set([...variables_1.SETS, "$delete"]);
/** Output types that say nothing about the value. */
const UNKNOWN = new Set(["Unknown", "Json"]);
/** Other output types, such as `String` or `User`, are text. */
const TYPES = new Map([
    ["Boolean", "boolean"],
    ["Number", "number"],
    ["BigInt", "number"],
]);
function union(all) {
    const found = new Set();
    for (const kinds of all) {
        if (!kinds)
            return null;
        for (const kind of kinds)
            found.add(kind);
    }
    return found;
}
function literalKind(text) {
    if (text === "true" || text === "false")
        return "boolean";
    if (!text.trim())
        return "empty";
    // Functions can print these for missing values
    if (["NaN", "null", "undefined"].includes(text.trim()))
        return "text";
    return isNaN(Number(text)) ? "word" : "number";
}
const isEmpty = (kinds) => kinds?.size === 1 && kinds.has("empty");
/** Text around calls may still form a number if the calls return digits or nothing. */
function mixedKind(parts, kinds) {
    const join = (value) => parts.reduce((text, part, i) => text + (isEmpty(kinds[i - 1]) ? "" : value) + part);
    const optional = kinds.some((each) => !each || each.has("text") || each.has("empty"));
    const forms = optional ? [join("1"), join("")] : [join("1")];
    return forms.every((form) => isNaN(Number(form))) ? "word" : "text";
}
/** Returns the literal text before, between and after the calls. */
function partsOf(code, { start, end, calls }) {
    const edges = [start, ...calls.flatMap((call) => [call.start, call.end]), end];
    const parts = [];
    for (let i = 0; i < edges.length; i += 2) {
        parts.push(code.slice(edges[i], edges[i + 1]).replace(/\\([^])/g, "$1"));
    }
    return parts;
}
/** Checks whether an assignment always runs before a read, either in the same argument or around it. */
const runsBefore = (assignments, read, calls) => calls.some((call) => call.end <= read.start
    ? assignments.includes(call)
    : call.start < read.start &&
        call.fields.some((field) => field.end > read.start && runsBefore(assignments, read, field.calls)));
/** Infers what the values in a code block can be. */
class Values {
    code;
    calls;
    registry;
    custom;
    version;
    results;
    assignments;
    /** Variables being resolved. A variable that depends on itself is unknown. */
    busy = new Set();
    /**
     * @param custom Whether the block is a custom function body, which can read the caller's variables.
     * @param results Results of custom functions shared between blocks.
     */
    constructor(code, calls, registry, custom, version, results = new Map()) {
        this.code = code;
        this.calls = calls;
        this.registry = registry;
        this.custom = custom;
        this.version = version;
        this.results = results;
    }
    /** Returns the possible kinds of an argument or a part of it. A missing argument is empty. */
    kindsOf(segment) {
        if (!segment)
            return new Set(["empty"]);
        const kinds = segment.calls.map((call) => this.ofCall(call));
        if (kinds.some((each) => each?.size === 0))
            return new Set();
        const parts = partsOf(this.code, segment);
        // An unknown function is part of the text
        if (parts.some((part) => part.includes("$")))
            return null;
        const shown = kinds.filter((each) => !isEmpty(each));
        if (!shown.length)
            return new Set([literalKind(parts.join(""))]);
        if (parts.some(Boolean))
            return new Set([mixedKind(parts, kinds)]);
        return shown.length === 1 ? shown[0] : null;
    }
    ofCall(call) {
        const { fn } = call;
        if ((0, calls_1.isComment)(call))
            return new Set(["empty"]);
        if ((0, calls_1.isInert)(call))
            return null;
        const kinds = this.resultOf(call);
        const ignoresModifiers = 
        // `$try` declares no output and returns the result of its second argument unchanged
        !fn.output?.length ||
            ((0, calls_1.isBuiltIn)(call) && calls_1.RAW_OUTPUT.has(fn.name)) ||
            (fn.code !== undefined && !(0, statements_1.since)(this.version, "2.7.0"));
        if (ignoresModifiers || kinds?.size === 0)
            return kinds;
        if (call.negated)
            return new Set(["empty"]);
        if (!call.count || !kinds)
            return kinds;
        // Only text is counted
        return new Set(["number", ...[...kinds].filter((kind) => kind === "boolean" || kind === "empty")]);
    }
    /** Returns the possible kinds of a function's result before modifiers. */
    resultOf(call) {
        const { fn } = call;
        if ((0, calls_1.isBuiltIn)(call)) {
            if (fn.name === "$return" || fn.name === "$stop")
                return new Set();
            if (fn.name === "$get")
                return this.ofVariable(call);
            if (fn.name === "$if")
                return union([this.kindsOf(call.fields[1]), this.kindsOf(call.fields[2])]);
            if (CHOICES.has(fn.name))
                return union(call.fields.map((field) => this.kindsOf(field)));
            if (variables_1.SETS.has(fn.name))
                return new Set(["empty"]);
            if (MISTYPED.has(fn.name) && fn.output?.includes("Number"))
                return null;
        }
        if (fn.code !== undefined)
            return this.ofCustom(fn);
        if (!fn.output?.length || fn.output.some((type) => UNKNOWN.has(type)))
            return null;
        return new Set(fn.output.map((type) => TYPES.get(type) ?? "text"));
    }
    /** Combines all assignments. The variable may be empty unless one of them always runs before the read. */
    ofVariable(read) {
        const name = read.fields[0]?.literal;
        if (this.assignments === undefined)
            this.assignments = (0, variables_1.assignmentsIn)((0, variables_1.running)(this.calls), CHANGES);
        if (!name || !this.assignments || this.busy.has(name))
            return null;
        const set = this.assignments.filter((call) => call.fields[0].literal === name);
        const assigned = runsBefore(set, read, this.calls);
        // Without a guaranteed assignment, a custom function may read the caller's variable
        if (!set.length || (this.custom && !assigned))
            return null;
        this.busy.add(name);
        const kinds = set.map(({ fn, fields }) => fn.name === "$let" ? this.kindsOf(fields[1]) : new Set([fn.name === "$delete" ? "empty" : "number"]));
        this.busy.delete(name);
        return union(assigned ? kinds : [...kinds, new Set(["empty"])]);
    }
    ofCustom(fn) {
        if (!this.results.has(fn)) {
            // The result of a recursive call is unknown
            this.results.set(fn, null);
            const { calls } = Parser_1.Parser.parse(fn.code, this.registry);
            const body = new Values(fn.code, calls, this.registry, true, this.version, this.results);
            this.results.set(fn, body.result());
        }
        return this.results.get(fn);
    }
    /** A custom function returns the argument of `$return` or the text of its whole body. */
    result() {
        const returnsIn = (calls) => calls.flatMap((call) => {
            if ((0, calls_1.isInert)(call))
                return [];
            if ((0, calls_1.isBuiltIn)(call) && call.fn.name === "$return")
                return [call];
            return call.fields.flatMap((field, i) => (0, statements_1.endsReturn)(call, i, this.version) ? [] : returnsIn(field.calls));
        });
        return union([
            ...returnsIn(this.calls).map((call) => this.kindsOf(call.fields[0])),
            this.kindsOf({ start: 0, end: this.code.length, calls: this.calls }),
        ]);
    }
}
exports.Values = Values;
//# sourceMappingURL=values.js.map