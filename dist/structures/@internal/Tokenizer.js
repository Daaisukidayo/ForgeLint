"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Tokenizer = void 0;
/** These keywords allow a regular expression to start at the next slash. */
const BEFORE_REGEX = new Set("return typeof case do else in of new delete void throw instanceof yield await".split(" "));
/** Treat non-ASCII characters as potential identifier characters during scanning. */
const isNameChar = (char, first) => (first ? /[A-Za-z_$]/ : /[\w$]/).test(char) || char.charCodeAt(0) > 127;
/** Splits JavaScript or TypeScript into names, strings, templates and punctuation. Skips comments and regexes. */
class Tokenizer {
    source;
    index = 0;
    constructor(source) {
        this.source = source;
    }
    all() {
        const tokens = [];
        for (let token = this.next(); token; token = this.next(token))
            tokens.push(token);
        return tokens;
    }
    /** Uses the preceding token to distinguish regular expressions from division. */
    next(previous) {
        this.skipBlank();
        const { source } = this;
        const start = this.index;
        if (start >= source.length)
            return null;
        const char = source[start];
        let type = "other";
        if (char === '"' || char === "'") {
            this.quoted(char);
            type = "string";
        }
        else if (char === "`") {
            if (this.template())
                type = "string";
        }
        else if (isNameChar(char, true)) {
            this.index++;
            while (this.index < source.length && isNameChar(source[this.index], false))
                this.index++;
            type = "name";
        }
        else if (/\d/.test(char)) {
            while (this.index < source.length && /[\w.]/.test(source[this.index]))
                this.index++;
        }
        else if (char === "/" && this.regexAfter(previous)) {
            this.regex();
        }
        else {
            this.index++;
            type = "punct";
        }
        return { type, start, end: this.index, value: source.slice(start, this.index) };
    }
    /** Skips whitespace, comments and the initial shebang. */
    skipBlank() {
        const { source } = this;
        for (;;) {
            const char = source[this.index];
            if (char === undefined)
                return;
            if (/\s/.test(char))
                this.index++;
            else if (source.startsWith("//", this.index) || (this.index === 0 && source.startsWith("#!"))) {
                const end = source.indexOf("\n", this.index);
                this.index = end === -1 ? source.length : end;
            }
            else if (source.startsWith("/*", this.index)) {
                const end = source.indexOf("*/", this.index + 2);
                this.index = end === -1 ? source.length : end + 2;
            }
            else
                return;
        }
    }
    quoted(quote) {
        const { source } = this;
        this.index++;
        while (this.index < source.length) {
            const char = source[this.index];
            if (char === "\\")
                this.index += 2;
            else if (char === quote) {
                this.index++;
                return;
            }
            else if (char === "\n")
                return;
            else
                this.index++;
        }
    }
    /** Returns whether the template contains only literal text. */
    template() {
        const { source } = this;
        let plain = true;
        this.index++;
        while (this.index < source.length) {
            const char = source[this.index];
            if (char === "\\")
                this.index += 2;
            else if (char === "`") {
                this.index++;
                break;
            }
            else if (char === "$" && source[this.index + 1] === "{") {
                this.index += 2;
                this.expression();
                plain = false;
            }
            else
                this.index++;
        }
        return plain;
    }
    /** Skips an interpolation, accounting for nested braces. */
    expression() {
        let depth = 0;
        let previous;
        for (let token = this.next(); token; token = this.next(previous)) {
            if (token.type === "punct" && token.value === "{")
                depth++;
            else if (token.type === "punct" && token.value === "}" && !depth--)
                return;
            previous = token;
        }
    }
    regexAfter(previous) {
        if (!previous)
            return true;
        if (previous.type === "punct")
            return !")]}".includes(previous.value);
        return previous.type === "name" && BEFORE_REGEX.has(previous.value);
    }
    regex() {
        const { source } = this;
        let inClass = false;
        this.index++;
        while (this.index < source.length) {
            const char = source[this.index];
            if (char === "\\") {
                this.index += 2;
                continue;
            }
            if (char === "\n")
                return;
            this.index++;
            if (char === "[")
                inClass = true;
            else if (char === "]")
                inClass = false;
            else if (char === "/" && !inClass)
                break;
        }
        while (this.index < source.length && /[a-z]/i.test(source[this.index]))
            this.index++;
    }
}
exports.Tokenizer = Tokenizer;
//# sourceMappingURL=Tokenizer.js.map