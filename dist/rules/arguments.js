"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.minimumArgs = void 0;
exports.getArg = getArg;
exports.invalidLiteral = invalidLiteral;
const SHOWN_VALUES = 8;
/** Types that accept empty text. */
const EMPTY_OK = new Set(["String", "Unknown", "Number", "BigInt", "Time"]);
const minimumArgs = (fn) => fn.args.map((arg) => arg.required).lastIndexOf(true) + 1;
exports.minimumArgs = minimumArgs;
/** Resolves every field at or beyond the rest parameter to the same argument. */
function getArg(fn, index) {
    const rest = fn.args.findIndex((arg) => arg.rest);
    return fn.args[rest !== -1 && index >= rest ? rest : index];
}
/** `m` is minutes, `M` is months. See ForgeScript's `TimeParser`. */
const TIME_UNITS = new Set(["s", "m", "h", "d", "w", "M", "y"]);
/** `1h30` reads as `1h`. See ForgeScript's `resolveTime`. */
function isTime(value) {
    if (!isNaN(Number(value)))
        return true;
    const digit = (char) => !!char && /[0-9]/.test(char);
    let digits = "";
    let unit = "";
    for (let i = 0; i < value.length; i++) {
        if (digit(value[i])) {
            digits += value[i];
            continue;
        }
        unit += value[i];
        if (i + 1 < value.length && !digit(value[i + 1]))
            continue;
        if (!TIME_UNITS.has(unit) || !digits)
            return false;
        digits = unit = "";
    }
    return true;
}
/**
 * Checks literal values using the runtime argument rules.
 * @returns A diagnostic suffix for an invalid value, or `undefined` if the value is valid or dynamic.
 */
function invalidLiteral(arg, field) {
    const value = field.literal;
    // ForgeScript skips empty optional arguments
    if (arg.condition || value === null || (!arg.required && !value))
        return;
    const received = JSON.stringify(value);
    if (!value && !EMPTY_OK.has(arg.type))
        return "is required but empty";
    switch (arg.type) {
        case "Number":
            return isNaN(Number(value)) ? `must be a number (got ${received})` : undefined;
        case "Boolean":
            return value === "true" || value === "false" ? undefined : `must be true or false (got ${received})`;
        case "Time":
            return isTime(value) ? undefined : `must be a time, e.g. 10s, 5m or 1h30m (got ${received})`;
        case "Enum": {
            if (!arg.enum || arg.enum.includes(value))
                return;
            const names = arg.enum.filter((name) => isNaN(Number(name)));
            // ForgeScript metadata omits the numeric keys, so such a value may be valid
            if (names.length === arg.enum.length && /^\d+$/.test(value))
                return;
            const more = names.length > SHOWN_VALUES ? ", ..." : "";
            return `must be one of ${names.slice(0, SHOWN_VALUES).join(", ")}${more} (got ${received})`;
        }
    }
}
//# sourceMappingURL=arguments.js.map