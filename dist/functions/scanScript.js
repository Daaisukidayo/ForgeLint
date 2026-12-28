"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scanScript = scanScript;
const Tokenizer_1 = require("../structures/@internal/Tokenizer");
const embedded_1 = require("./embedded");
const OPENERS = { "}": "{", ")": "(", "]": "[" };
const CONSTRUCTORS = new Set(["NativeFunction", "ForgeFunction"]);
/** Decodes a string token when its value is statically available. */
function textOf(source, token) {
    if (token?.type !== "string" || !(0, embedded_1.validEscapes)(token.value))
        return null;
    return (0, embedded_1.cook)(source, { start: token.start + 1, end: token.end - 1, raw: false }).code;
}
/** Returns the property name represented by an identifier or string token. */
function keyOf(source, token) {
    return token.type === "name" ? token.value : textOf(source, token);
}
/** Returns a boolean literal, `undefined` for a missing key or `null` for a dynamic value. */
const booleanAt = (source, tokens, index) => index === undefined ? undefined : (valueAt(source, tokens, index).value?.flag ?? null);
/** Reads plain strings and raw templates, skipping concatenations and dynamic expressions. */
function literalAt(tokens, index) {
    let raw = false;
    if (tokens[index]?.value === "String" && tokens[index + 1]?.value === "." && tokens[index + 2]?.value === "raw") {
        raw = true;
        index += 3;
    }
    const token = tokens[index];
    if (token?.type !== "string" || tokens[index + 1]?.value === "+")
        return null;
    if (!raw && !(0, embedded_1.validEscapes)(token.value))
        return null;
    return { start: token.start + 1, end: token.end - 1, raw };
}
/** @returns The index of the top-level `,` or closing bracket that ends the value at `index`. */
function skip(tokens, index) {
    let depth = 0;
    for (let i = index; i < tokens.length; i++) {
        const { type, value } = tokens[i];
        if (type !== "punct")
            continue;
        if ("([{".includes(value))
            depth++;
        else if (")]}".includes(value)) {
            if (!depth)
                return i;
            depth--;
        }
        else if (value === "," && !depth)
            return i;
    }
    return tokens.length;
}
/** Reads a string, number, boolean or `a.b.c`. Anything else is `null`. */
function valueAt(source, tokens, index) {
    const token = tokens[index];
    // A shorthand property has no value token
    if (!token)
        return { value: null, next: index };
    let value = null;
    let next = index + 1;
    const text = textOf(source, token);
    if (text !== null)
        value = { text };
    else if (token?.type === "other" && /^\d/.test(token.value))
        value = { text: token.value };
    else if (token?.value === "true" || token?.value === "false")
        value = { flag: token.value === "true" };
    else if (token?.type === "name") {
        const chain = [token.value];
        while (tokens[next]?.value === "." && tokens[next + 1]?.type === "name") {
            chain.push(tokens[next + 1].value);
            next += 2;
        }
        value = { chain };
    }
    // Reject expressions that continue beyond the literal or property chain
    if (value && skip(tokens, index) === next)
        return { value, next };
    return { value: null, next: skip(tokens, index) };
}
/** Reads comma-separated items up to the closing delimiter. Incomplete or dynamic lists return `null`. */
function listAt(tokens, index, close, item) {
    const items = [];
    let i = index;
    while (i < tokens.length && tokens[i].value !== close) {
        if (tokens[i].value === ",") {
            i++;
            continue;
        }
        const { value, next } = item(i);
        if (value === null)
            return { value: null, next: index };
        items.push(value);
        i = next;
    }
    return i < tokens.length ? { value: items, next: i + 1 } : { value: null, next: index };
}
/** Reads a property map, marking dynamic values as `null`. */
function objectAt(source, tokens, index) {
    if (tokens[index]?.value !== "{")
        return { value: null, next: index };
    const { value: pairs, next } = listAt(tokens, index + 1, "}", (i) => {
        // Only explicit property assignments have a statically readable value
        const key = keyOf(source, tokens[i]);
        if (key === null || tokens[i + 1]?.value !== ":")
            return { value: null, next: i };
        const { value, next } = valueAt(source, tokens, i + 2);
        return { value: [key, value], next };
    });
    return { value: pairs && new Map(pairs), next };
}
/** Reads a literal array when every item can be resolved. */
const arrayAt = (tokens, index, item) => index === undefined || tokens[index]?.value !== "[" ? null : listAt(tokens, index + 1, "]", item).value;
/** Distinguishes a missing property from an unresolved boolean value. */
const flagOf = (keys, key) => keys.has(key) ? (keys.get(key)?.flag ?? null) : undefined;
/** `"Number"` or `ArgType.Number`. */
const typeOf = (value) => value?.text ?? (value?.chain?.at(-2) === "ArgType" ? value.chain.at(-1) : undefined);
/** Reads a named custom parameter or a parameter options object. */
function paramAt(source, tokens, index) {
    const text = textOf(source, tokens[index]);
    if (text !== null)
        return { value: text, next: index + 1 };
    const { value: keys, next } = objectAt(source, tokens, index);
    const name = keys?.get("name")?.text;
    if (!keys || !name)
        return { value: null, next };
    const param = { name };
    for (const key of ["required", "rest"]) {
        const flag = flagOf(keys, key);
        if (flag === null)
            return { value: null, next };
        if (flag !== undefined)
            param[key] = flag;
    }
    if (keys.has("type")) {
        param.type = typeOf(keys.get("type"));
        if (!param.type)
            return { value: null, next };
    }
    return { value: param, next };
}
/** Reads a native argument object or an `Arg` helper call. */
function argAt(source, tokens, index) {
    if (tokens[index]?.value === "{") {
        const { value: keys, next } = objectAt(source, tokens, index);
        const name = keys?.get("name")?.text;
        // ForgeScript defaults to Unknown when the argument type is omitted
        const type = keys?.has("type") ? typeOf(keys.get("type")) : "Unknown";
        const flags = keys ? ["required", "rest", "condition"].map((key) => flagOf(keys, key)) : [null];
        if (!name || !type || flags.includes(null))
            return { value: null, next };
        const [required, rest, condition] = flags;
        return { value: { name, type, required: !!required, rest: !!rest, condition: !!condition }, next };
    }
    // Allow namespace prefixes added by the TypeScript compiler
    if (tokens[index]?.type !== "name")
        return { value: null, next: index };
    const chain = [tokens[index].value];
    let at = index;
    while (tokens[at + 1]?.value === "." && tokens[at + 2]?.type === "name") {
        chain.push(tokens[at + 2].value);
        at += 2;
    }
    if (chain.at(-2) !== "Arg" || tokens[at + 1]?.value !== "(")
        return { value: null, next: index };
    const { value: values, next } = listAt(tokens, at + 2, ")", (i) => {
        const { value, next } = valueAt(source, tokens, i);
        return { value: value?.flag ?? value?.text, next };
    });
    return values ? { value: { method: chain.at(-1), values }, next } : { value: null, next: index };
}
/** Accepts a standalone string value and skips concatenated expressions. */
const stringAt = (source, tokens, index = -1) => [",", "}", "]", "as"].includes(tokens[index + 1]?.value) ? textOf(source, tokens[index]) : null;
/** Extracts a function definition after scanning its complete options object. */
function definitionOf(source, tokens, frame, functions) {
    const keys = frame.keys;
    const name = stringAt(source, tokens, keys.get("name"));
    if (name === null)
        return null;
    const brackets = booleanAt(source, tokens, keys.get("brackets"));
    if (frame.ctor === "NativeFunction") {
        if (!name.startsWith("$"))
            return null;
        const unwrap = booleanAt(source, tokens, keys.get("unwrap"));
        const aliases = arrayAt(tokens, keys.get("aliases"), (i) => ({ value: textOf(source, tokens[i]), next: i + 1 }));
        return {
            name,
            kind: "native",
            brackets,
            params: null,
            firstParamCondition: false,
            args: keys.has("args") ? arrayAt(tokens, keys.get("args"), (i) => argAt(source, tokens, i)) : [],
            unwrap: unwrap === undefined ? false : unwrap,
            aliases: aliases ?? [],
            deprecated: booleanAt(source, tokens, keys.get("deprecated")) === true,
        };
    }
    // Outside function directories, a name and a code property can also describe unrelated data
    const plain = keys.has("code") && (keys.has("params") || functions);
    if (frame.ctor !== "ForgeFunction" && !plain)
        return null;
    return {
        name,
        kind: "custom",
        brackets,
        params: keys.has("params") ? arrayAt(tokens, keys.get("params"), (i) => paramAt(source, tokens, i)) : [],
        firstParamCondition: booleanAt(source, tokens, keys.get("firstParamCondition")) === true,
        code: stringAt(source, tokens, keys.get("code")),
    };
}
/** Reads a command event name. Slash command objects carry `data` and use a different type system. */
function eventOf(source, tokens, frame) {
    const index = frame.keys.get("type");
    const name = stringAt(source, tokens, index);
    if (name === null || frame.keys.has("data"))
        return undefined;
    return { name, start: tokens[index].start + 1, end: tokens[index].end - 1 };
}
/** Starts a frame at an opening delimiter. Objects also record their properties and function constructor. */
function openFrame(tokens, index) {
    const char = tokens[index].value;
    if (char !== "{")
        return { char };
    const ctor = tokens[index - 1]?.value === "(" ? tokens[index - 2]?.value : undefined;
    return { char, keys: new Map(), ctor: ctor && CONSTRUCTORS.has(ctor) ? ctor : undefined };
}
/**
 * Records the object property that starts at `index`.
 * @param properties Object properties containing ForgeScript.
 * @returns The code literal assigned to the property, if any.
 */
function parseProperty(source, tokens, index, frame, properties) {
    const before = tokens[index - 1];
    if (!frame?.keys || before?.type !== "punct" || (before.value !== "{" && before.value !== ","))
        return null;
    const token = tokens[index];
    const after = tokens[index + 1];
    // A spread may supply the command type
    if (token.type === "punct" && token.value === ".")
        frame.spread = true;
    // Record shorthand keys even when their values are unknown
    if (token.type === "name" && (after?.value === "," || after?.value === "}")) {
        frame.keys.set(token.value, -1);
        return null;
    }
    if (after?.type !== "punct" || after.value !== ":")
        return null;
    const key = keyOf(source, token);
    if (key === null)
        return null;
    frame.keys.set(key, index + 2);
    if (!properties.has(key))
        return null;
    const literal = literalAt(tokens, index + 2);
    // Only the standard code property associates an event with the command
    if (literal && key === "code")
        frame.code = literal;
    return literal;
}
/**
 * Assigns the command event to the code of a completed object.
 * @param properties Object properties containing ForgeScript.
 * @returns An empty placeholder that retains event validation for dynamic code, if needed.
 */
function linkEvent(source, tokens, frame, properties) {
    const event = eventOf(source, tokens, frame);
    if (!event)
        return null;
    if (frame.code) {
        frame.code.event = event;
        return null;
    }
    const code = frame.keys.get("code");
    // Only string-like code values provide evidence of a command
    if (code === undefined || !properties.has("code") || !/^["'`]/.test(tokens[code]?.value))
        return null;
    return { start: event.start, end: event.start, raw: false, event };
}
/**
 * Finds ForgeScript code and function definitions without executing the source file.
 * @param keys Object properties containing ForgeScript.
 * @param functions Whether to recognize parameterless custom functions in a configured function directory.
 */
function scanScript(source, keys, functions = false) {
    const tokens = new Tokenizer_1.Tokenizer(source).all();
    const literals = [];
    const definitions = [];
    const stack = [];
    tokens.forEach((token, i) => {
        if (token.type === "punct" && "{([".includes(token.value)) {
            stack.push(openFrame(tokens, i));
            return;
        }
        if (token.type !== "punct" || !(token.value in OPENERS)) {
            const literal = parseProperty(source, tokens, i, stack.at(-1), keys);
            if (literal)
                literals.push(literal);
            return;
        }
        // Recover from mismatched brackets by finding the nearest matching opener
        const at = stack.map((frame) => frame.char).lastIndexOf(OPENERS[token.value]);
        if (at === -1)
            return;
        const [frame] = stack.splice(at);
        if (!frame.keys)
            return;
        const definition = definitionOf(source, tokens, frame, functions);
        if (definition)
            definitions.push(definition);
        const typeless = !frame.spread && !frame.keys.has("type") && !frame.keys.has("data");
        if (frame.code && (definition?.kind === "custom" || typeless))
            frame.code.custom = true;
        const placeholder = linkEvent(source, tokens, frame, keys);
        if (placeholder)
            literals.push(placeholder);
    });
    return { literals, definitions };
}
//# sourceMappingURL=scanScript.js.map