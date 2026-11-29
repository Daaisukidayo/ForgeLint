"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Parser = void 0;
exports.flatten = flatten;
const text_1 = require("../functions/text");
const types_1 = require("../types");
/** ForgeScript names are letters and digits. */
const WORD = /[A-Za-z][A-Za-z0-9]*/y;
/** @returns The calls and all calls nested in them, in code order. */
function flatten(calls) {
    return calls.flatMap((call) => [call, ...flatten(call.fields.flatMap((field) => field.calls))]);
}
/**
 * Reads ForgeScript and doesn't stop at the first problem.
 * Code that compiles comes out as the calls and fields the ForgeScript compiler makes.
 */
class Parser {
    code;
    registry;
    escaped;
    index = 0;
    findings = [];
    /** `suggest` is the slow part: a name gets it once. */
    guesses = new Map();
    constructor(code, registry, escaped) {
        this.code = code;
        this.registry = registry;
        this.escaped = escaped;
    }
    /** @param escaped How an escaped `]` is written where the code lives, e.g. `\\]` in a JavaScript string. */
    static parse(code, registry, escaped = "\\]") {
        const parser = new Parser(code, registry, escaped);
        return { calls: parser.top(), findings: parser.findings };
    }
    top() {
        const calls = [];
        // text `[`s: the `]` closing one isn't stray
        let open = 0;
        while (this.index < this.code.length) {
            const char = this.code[this.index];
            if (char === "\\") {
                // `\]` closes a text `[`
                if (this.code[this.index + 1] === "]" && open)
                    open--;
                this.index += 2;
                continue;
            }
            if (char === "$") {
                const call = this.call();
                if (call)
                    calls.push(call);
                continue;
            }
            if (char === "[")
                open++;
            else if (char === "]") {
                if (open)
                    open--;
                else {
                    this.find(types_1.Rule.strayBracket, this.index, this.index + 1, `This ] closes nothing and is printed as text (if that's intended, escape it: ${this.escaped})`);
                }
            }
            this.index++;
        }
        return calls;
    }
    /** At a `$`: reads the call, or reports an unknown name and steps over the `$`. */
    call() {
        const start = this.index;
        let index = start + 1;
        // `$!fn` gives no output, `$#fn` fails silently, `$@[...]fn` counts
        const negated = this.code[index] === "!";
        if (negated)
            index++;
        const silent = this.code[index] === "#";
        if (silent)
            index++;
        const countEnd = this.countEnd(index);
        const count = countEnd === -1 ? null : this.code.slice(index, countEnd);
        if (count)
            index = countEnd;
        WORD.lastIndex = index;
        const word = WORD.exec(this.code)?.[0] ?? "";
        const match = this.registry.match(this.code, index);
        if (!match) {
            if (word)
                this.unknown(start, index + word.length, word);
            else
                this.misordered(start);
            this.index = start + 1;
            return null;
        }
        const { fn, spelling } = match;
        const nameEnd = index + match.length;
        const call = {
            fn,
            spelling,
            start,
            negated,
            silent,
            count,
            nameStart: index,
            nameEnd,
            open: null,
            close: null,
            separators: [],
            fields: [],
            end: nameEnd,
        };
        this.index = nameEnd;
        const glued = word.length > match.length;
        if (glued)
            this.glued(start, index, word, match, true);
        if (this.code[nameEnd] !== "[") {
            if (fn.brackets && !glued) {
                this.find(types_1.Rule.missingBrackets, start, nameEnd, `Function ${spelling} requires brackets (usage: ${(0, text_1.signature)(fn)})`, true);
            }
            return call;
        }
        if (fn.brackets === undefined) {
            this.find(types_1.Rule.unexpectedBrackets, nameEnd, nameEnd + 1, `Function ${spelling} takes no arguments (this [ and what follows is printed as text)`);
            return call;
        }
        call.open = nameEnd;
        this.index = nameEnd + 1;
        for (;;) {
            call.fields.push(this.field(call));
            const char = this.code[this.index];
            if (char === ";") {
                call.separators.push(this.index++);
                continue;
            }
            if (char === "]")
                call.close = this.index++;
            else
                this.find(types_1.Rule.unclosedBracket, start, nameEnd + 1, `${spelling}[ is never closed (add a ])`, true);
            break;
        }
        call.end = Math.min(this.index, this.code.length);
        this.tooMany(call);
        return call;
    }
    /** Reads a field up to its `;` or `]` and stops there. */
    field(owner) {
        const start = this.index;
        const calls = [];
        // text `[`s. A `]` closes the function anyway
        let open = 0;
        let text = "";
        while (this.index < this.code.length) {
            const char = this.code[this.index];
            if (char === "\\") {
                if (this.code[this.index + 1] === "]" && open)
                    open--;
                text += this.code[this.index + 1] ?? "";
                this.index += 2;
                continue;
            }
            if (char === ";" || char === "]") {
                if (char === "]" && open) {
                    this.find(types_1.Rule.unescapedBracket, this.index, this.index + 1, `This ] closes ${owner.spelling}, not the [ before it (escape it: ${this.escaped})`);
                }
                break;
            }
            if (char === "$") {
                const call = this.call();
                if (call)
                    calls.push(call);
                else
                    text += "$";
                continue;
            }
            if (char === "[")
                open++;
            text += char;
            this.index++;
        }
        return { start, end: Math.min(this.index, this.code.length), calls, literal: calls.length ? null : text };
    }
    /**
     * At a `$` with no function right after `!`, `#` and `@[...]` in that order.
     * Reports them in another order, or an `@[` without a `]` and a function name after it on its line.
     */
    misordered(start) {
        let index = start + 1;
        let negated = "";
        let silent = "";
        let count = "";
        for (;;) {
            const char = this.code[index];
            if (char === "!" || char === "#") {
                if (char === "!")
                    negated = char;
                else
                    silent = char;
                index++;
                continue;
            }
            const end = this.countEnd(index);
            if (end === -1)
                break;
            count = this.code.slice(index, end);
            index = end;
        }
        WORD.lastIndex = index;
        const word = WORD.exec(this.code)?.[0] ?? "";
        const match = this.registry.match(this.code, index);
        if (match && index > start + 1) {
            // what forgescript reads. The glued rest is the other problem
            const name = match.spelling.slice(1);
            this.find(types_1.Rule.modifierOrder, start, index + match.length, `${this.code.slice(start, index)}${name} is printed as text (ForgeScript reads $!, $# and $@[...] only in this order, write $${negated}${silent}${count}${name})`);
            if (word.length > match.length)
                this.glued(start, index, word, match, false);
        }
        else if (word && index > start + 1) {
            // printed as text either way, the name is what to fix
            this.unknown(start, index + word.length, word, undefined, false);
        }
        else if (count || this.code.startsWith("@[", index)) {
            const line = this.code.indexOf("\n", start);
            this.find(types_1.Rule.modifierOrder, start, line === -1 ? this.code.length : line, "$@[...] is printed as text (it needs its ] and the function name right after it, on the same line)");
        }
    }
    /**
     * ForgeScript's `@\[(.*?)\]` grows up to the first `]` on the line with a function name right after it: `$@[a]b]ping` counts by `a]b`.
     * @returns Right after that `]`, else after the first one on the line. `-1` if there's none on the line.
     */
    countEnd(index) {
        if (!this.code.startsWith("@[", index))
            return -1;
        const line = this.code.indexOf("\n", index + 2);
        const stop = line === -1 ? this.code.length : line;
        let first = -1;
        for (let close = this.code.indexOf("]", index + 2); close !== -1 && close < stop; close = this.code.indexOf("]", close + 1)) {
            if (this.registry.match(this.code, close + 1))
                return close + 1;
            if (first === -1)
                first = close + 1;
        }
        return first;
    }
    /** ForgeScript won't compile fields past the last argument. */
    tooMany(call) {
        const { fn } = call;
        if (fn.loose || fn.args.some((arg) => arg.rest) || call.fields.length <= fn.args.length)
            return;
        this.find(types_1.Rule.tooManyArguments, call.separators[fn.args.length - 1] ?? call.open, call.close ?? call.end, `Function ${call.spelling} takes at most ${(0, text_1.plural)(fn.args.length, "argument")}, got ${call.fields.length} (usage: ${(0, text_1.signature)(fn, call.spelling)})`, true);
    }
    /**
     * At a name longer than the function it starts with. `$getUserVar` without ForgeDB is `$get` and `UserVar`, which won't compile
     * (`$get` needs brackets). `$pingms` is `$ping` and `ms`, and runs fine, probably on purpose.
     * @param fatal Whether ForgeScript compiles it as a function. Modifiers in the wrong order make it text.
     */
    glued(start, index, word, match, fatal) {
        if (match.fn.brackets)
            return this.unknown(start, index + word.length, word, match.spelling, fatal);
        this.find(types_1.Rule.gluedName, start, index + word.length, `$${word} reads as ${match.spelling} followed by "${word.slice(match.length)}" (if you meant another function, is its extension installed?)`);
    }
    /**
     * @param read The function ForgeScript reads instead, glued to the rest. It needs brackets.
     * @param fatal Whether ForgeScript won't compile it.
     */
    unknown(start, end, word, read, fatal = !!read) {
        const name = `$${word}`;
        if (!this.guesses.has(name))
            this.guesses.set(name, this.registry.suggest(name));
        const guess = this.guesses.get(name);
        const reads = read ? `ForgeScript reads it as ${read} followed by "${word.slice(read.length - 1)}", ` : "";
        const hint = guess ? `did you mean ${guess}?` : "is the extension that adds it installed?";
        const message = `Unknown function with name ${name} (${reads}${hint})`;
        this.find(types_1.Rule.unknownFunction, start, end, message, fatal);
    }
    find(rule, start, end, message, fatal = false) {
        this.findings.push({ rule, message, start, end, fatal });
    }
}
exports.Parser = Parser;
//# sourceMappingURL=Parser.js.map