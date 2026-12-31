import { plural, signature } from "../utils/text"
import { type IFunctionInfo, Rule } from "../types"
import type { FunctionRegistry, IFunctionMatch } from "./FunctionRegistry"

/** A single argument field in a function call. */
export interface IField {
    start: number
    /** The offset of the next separator, closing bracket or end of input. */
    end: number
    /** Function calls nested directly in this field. */
    calls: ICall[]
    /** The decoded literal value, or `null` if the field contains a function call. */
    literal: string | null
}

/** A parsed ForgeScript function call. */
export interface ICall {
    fn: IFunctionInfo
    /** The name as declared, e.g. `$authorID` for `$AUTHORID`. */
    spelling: string
    /** The offset of the leading dollar sign. */
    start: number
    /** Whether `$!` suppresses the output. */
    negated: boolean
    /** Whether `$#` suppresses errors. */
    silent: boolean
    /** The count modifier as written, or `null` if omitted. */
    count: string | null
    /** The first character of the function name after any modifiers. */
    nameStart: number
    nameEnd: number
    /** The opening bracket offset, or `null` for a call without brackets. */
    open: number | null
    /** The closing bracket offset, or `null` if absent. */
    close: number | null
    /** The offsets of the argument separators. */
    separators: number[]
    fields: IField[]
    /** The exclusive end offset of the call. */
    end: number
}

/** A diagnostic before the linter applies rule settings and resolves source positions. */
export interface IFinding {
    rule: Rule
    message: string
    start: number
    end: number
    /** Whether this problem prevents ForgeScript from compiling the code. */
    fatal?: boolean
}

/** The function calls and syntax problems found in a code block. */
export interface IParsed {
    /** Top-level calls. */
    calls: ICall[]
    /** Syntax problems found during parsing. */
    findings: IFinding[]
    /** The offset after the last top-level call. ForgeScript prints backslashes in the remaining text. */
    tail: number
}

/** Function names start with a letter and may contain digits. */
const WORD = /[A-Za-z][A-Za-z0-9]*/y

/** Recover a misspelled name after a bracket, e.g. $@[a]b]pnig. */
const EXTRA_BRACKETS = /(?:[a-zA-Z0-9]*\])+(?=[a-zA-Z])/y

/** Returns all calls, including nested calls, in source order. */
export function flatten(calls: ICall[]): ICall[] {
    return calls.flatMap((call) => [call, ...flatten(call.fields.flatMap((field) => field.calls))])
}

/** Parses ForgeScript and collects syntax problems without stopping at the first error. */
export class Parser {
    private index = 0
    private tail = 0
    // Avoid searching the same line again after a count modifier with an unknown function
    private noCountMatchBefore = 0
    private readonly findings: IFinding[] = []
    /** Keep one spelling suggestion per unknown name during parsing. */
    private readonly guesses = new Map<string, string | undefined>()

    private constructor(
        private readonly code: string,
        private readonly registry: FunctionRegistry,
        private readonly escaped: string
    ) {}

    /**
     * Parses a code block using the supplied function registry.
     * @param escaped The escape sequence to suggest for a literal closing bracket.
     * @returns The top-level calls and syntax problems.
     */
    public static parse(code: string, registry: FunctionRegistry, escaped = "\\]"): IParsed {
        const parser = new Parser(code, registry, escaped)
        return { calls: parser.top(), findings: parser.findings, tail: parser.tail }
    }

    private top() {
        const calls: ICall[] = []
        const strays: number[] = []
        // Track literal opening brackets so matched pairs remain valid text
        let open = 0

        while (this.index < this.code.length) {
            const char = this.code[this.index]

            if (char === "\\") {
                // An escaped closing bracket can complete a literal pair
                if (this.code[this.index + 1] === "]" && open) open--
                this.index += 2
                continue
            }

            if (char === "$") {
                const call = this.call()
                if (call) calls.push(call)
                continue
            }

            if (char === "[") open++
            else if (char === "]") {
                if (open) open--
                else strays.push(this.index)
            }

            this.index++
        }

        this.tail = calls.at(-1)?.end ?? 0
        for (const at of strays) {
            const hint = at < this.tail ? `escape it: ${this.escaped}` : "remove it if it is not intended"
            this.find(Rule.strayBracket, at, at + 1, `Unmatched ] is printed as text (${hint})`)
        }

        return calls
    }

    /** Parses a function call or advances past an unrecognized dollar sign. */
    private call(nested = false): ICall | null {
        const start = this.index
        let index = start + 1

        // Read the output, error and count modifiers in ForgeScript order
        const negated = this.code[index] === "!"
        if (negated) index++
        const silent = this.code[index] === "#"
        if (silent) index++
        const countEnd = this.countEnd(index, nested)
        const count = countEnd === -1 ? null : this.code.slice(index, countEnd)
        if (count) index = countEnd

        WORD.lastIndex = index
        const word = WORD.exec(this.code)?.[0] ?? ""
        const match = this.registry.match(this.code, index)

        if (!match) {
            if (word) this.unknown(start, index + word.length, word)
            else this.misordered(start)
            // A separator is one token even when the function name is unknown
            this.index = count && word ? index : start + 1
            return null
        }

        const { fn, spelling } = match
        const nameEnd = index + match.length
        const call: ICall = {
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
        }
        this.index = nameEnd

        const glued = word.length > match.length
        if (glued) this.glued(start, index, word, match, true)

        if (this.code[nameEnd] !== "[") {
            if (fn.brackets && !glued) {
                this.find(
                    Rule.missingBrackets,
                    start,
                    nameEnd,
                    `Function ${spelling} requires brackets (usage: ${signature(fn)})`,
                    true
                )
            }
            return call
        }

        if (fn.brackets === undefined) {
            this.find(
                Rule.unexpectedBrackets,
                nameEnd,
                nameEnd + 1,
                `Function ${spelling} takes no arguments (ForgeScript prints the brackets and their contents as text)`
            )
            return call
        }

        call.open = nameEnd
        this.index = nameEnd + 1

        for (;;) {
            call.fields.push(this.field(call))
            const char = this.code[this.index]

            if (char === ";") {
                call.separators.push(this.index++)
                continue
            }

            if (char === "]") call.close = this.index++
            else
                this.find(
                    Rule.unclosedBracket,
                    start,
                    nameEnd + 1,
                    `Function ${spelling} is missing a closing bracket ]`,
                    true
                )
            break
        }

        call.end = Math.min(this.index, this.code.length)
        this.tooMany(call)
        return call
    }

    /** Reads an argument up to its separator or closing bracket. */
    private field(owner: ICall): IField {
        const start = this.index
        const calls: ICall[] = []
        // An unescaped closing bracket ends the call even after a literal opening bracket
        let open = 0
        let text = ""

        while (this.index < this.code.length) {
            const char = this.code[this.index]

            if (char === "\\") {
                if (this.code[this.index + 1] === "]" && open) open--
                text += this.code[this.index + 1] ?? ""
                this.index += 2
                continue
            }

            if (char === ";" || char === "]") {
                if (char === "]" && open) {
                    this.find(
                        Rule.unescapedBracket,
                        this.index,
                        this.index + 1,
                        `This ] closes ${owner.spelling}, not the [ before it (escape it: ${this.escaped})`
                    )
                }
                break
            }

            if (char === "$") {
                const at = this.index
                const call = this.call(true)
                if (call) calls.push(call)
                else text += this.code.slice(at, this.index)
                continue
            }

            if (char === "[") open++
            text += char
            this.index++
        }

        return { start, end: Math.min(this.index, this.code.length), calls, literal: calls.length ? null : text }
    }

    /** Reports incomplete or incorrectly ordered modifiers. */
    private misordered(start: number) {
        let index = start + 1
        let negated = ""
        let silent = ""
        let count = ""

        while (true) {
            const char = this.code[index]
            if (char === "!" || char === "#") {
                if (char === "!") negated = char
                else silent = char
                index++
                continue
            }

            const end = this.countEnd(index)
            if (end === -1) break

            count = this.code.slice(index, end)
            index = end
        }

        WORD.lastIndex = index
        const word = WORD.exec(this.code)?.[0] ?? ""
        const match = this.registry.match(this.code, index)
        if (match && index > start + 1) {
            // Report any trailing text separately from the incorrect modifier order
            const name = match.spelling.slice(1)
            this.find(
                Rule.modifierOrder,
                start,
                index + match.length,
                `${this.code.slice(start, index)}${name} is printed as text (for the correct modifier order, write $${negated}${silent}${count}${name})`
            )
            if (word.length > match.length) this.glued(start, index, word, match, false)
        } else if (word && index > start + 1) {
            // Resolve the unknown function name before suggesting a modifier order
            this.unknown(start, index + word.length, word, undefined, false)
        } else if (count || this.code.startsWith("@[", index)) {
            const line = this.code.indexOf("\n", start)
            this.find(
                Rule.modifierOrder,
                start,
                line === -1 ? this.code.length : line,
                "$@[...] is printed as text (place the closing ] and the function name on the same line)"
            )
        }
    }

    /** ForgeScript ends the separator at the first ] followed by a registered name on the same line. */
    private countEnd(index: number, nested = false) {
        if (!this.code.startsWith("@[", index)) return -1

        let first = -1
        let at = index + 2
        for (; at < this.code.length; at++) {
            const char = this.code[at]
            if (char === "\n" || char === "\r" || char === "\u2028" || char === "\u2029") break
            if (char !== "]") continue
            if (first === -1) first = at + 1
            if (at < this.noCountMatchBefore) break
            if (this.registry.match(this.code, at + 1)) return at + 1
        }
        this.noCountMatchBefore = Math.max(this.noCountMatchBefore, at)
        // A later ] can close the enclosing call when the nested name is unknown
        if (first === -1 || nested) return first

        EXTRA_BRACKETS.lastIndex = first
        return EXTRA_BRACKETS.test(this.code) ? EXTRA_BRACKETS.lastIndex : first
    }

    /** Flags excess fields before ForgeScript attempts to compile them. */
    private tooMany(call: ICall) {
        const { fn } = call
        if (fn.loose || fn.args.some((arg) => arg.rest) || call.fields.length <= fn.args.length) return

        this.find(
            Rule.tooManyArguments,
            call.separators[fn.args.length - 1] ?? call.open!,
            call.close ?? call.end,
            `Function ${call.spelling} takes at most ${plural(fn.args.length, "argument")}, got ${call.fields.length} (usage: ${signature(fn, call.spelling)})`,
            true
        )
    }

    /** Distinguishes partial matches such as `$pingms` from invalid calls that require brackets. */
    private glued(start: number, index: number, word: string, match: IFunctionMatch, fatal: boolean) {
        if (match.fn.brackets) return this.unknown(start, index + word.length, word, match.spelling, fatal)

        this.find(
            Rule.gluedName,
            start,
            index + word.length,
            `$${word} reads as ${match.spelling} followed by "${word.slice(match.length)}" (if you meant another function, is its extension installed?)`
        )
    }

    /**
     * Reports an unknown name with a spelling suggestion or extension hint.
     * @param read A registered prefix that would require brackets.
     * @param fatal Whether the call prevents compilation.
     */
    private unknown(start: number, end: number, word: string, read?: string, fatal = !!read) {
        const name = `$${word}`
        if (!this.guesses.has(name)) this.guesses.set(name, this.registry.suggest(name))
        const guess = this.guesses.get(name)

        const reads = read ? `ForgeScript reads it as ${read} followed by "${word.slice(read.length - 1)}", ` : ""
        const hint = guess ? `did you mean ${guess}?` : "is the extension that adds it installed?"
        const message = `Unknown function with name ${name} (${reads}${hint})`

        this.find(Rule.unknownFunction, start, end, message, fatal)
    }

    private find(rule: Rule, start: number, end: number, message: string, fatal = false) {
        this.findings.push({ rule, message, start, end, fatal })
    }
}
