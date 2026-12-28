import { closest } from "../utils/text"
import type { IFunctionInfo } from "../types"

interface IEntry {
    fn: IFunctionInfo
    /** The name or alias as declared, e.g. `$authorID`. */
    spelling: string
}

/** A function or alias matched in a ForgeScript expression. */
export interface IFunctionMatch extends IEntry {
    /** The number of matched characters after the dollar sign. */
    length: number
}

const getFunctionKey = (name: string) => (name.startsWith("$") ? name : `$${name}`).toLowerCase()

/** Resolves functions and aliases case-insensitively, preferring the longest match. */
export class FunctionRegistry {
    /** Maps a lowercased name or alias to its entry. */
    private readonly entries = new Map<string, IEntry>()
    /** Distinct name lengths in descending order. Rebuilt after registration changes. */
    private lengths: number[] | null = null

    public constructor(fns: Iterable<IFunctionInfo> = []) {
        for (const fn of fns) this.add(fn)
    }

    /** Creates a registry entry without a known argument signature. */
    public static loose(name: string, source: string, brackets: boolean | undefined = false): IFunctionInfo {
        return {
            name: name.startsWith("$") ? name : `$${name}`,
            aliases: [],
            brackets,
            args: [],
            unwrap: false,
            deprecated: false,
            description: "",
            source,
            loose: true,
            // A name alone cannot describe access to the caller's variables
            opaque: true,
        }
    }

    /**
     * Registers a function and its available aliases.
     * @param override Whether to replace an existing function with the same name.
     * @returns Whether the function was added to the registry.
     */
    public add(fn: IFunctionInfo, override = false) {
        const key = getFunctionKey(fn.name)
        const taken = this.entries.get(key)

        if (taken && getFunctionKey(taken.fn.name) === key) {
            if (!override) return false
            this.remove(taken.fn)
        }

        this.entries.set(key, { fn, spelling: fn.name })
        for (const alias of fn.aliases) {
            if (!this.entries.has(getFunctionKey(alias)))
                this.entries.set(getFunctionKey(alias), { fn, spelling: alias })
        }

        this.lengths = null
        return true
    }

    private remove(fn: IFunctionInfo) {
        for (const [key, entry] of this.entries) if (entry.fn === fn) this.entries.delete(key)
    }

    /** Looks up a name or alias with or without the leading dollar sign. */
    public get(name: string) {
        return this.entries.get(getFunctionKey(name))?.fn
    }

    /**
     * Finds the longest registered name or alias at the given position.
     * @param index The offset immediately after the dollar sign and any modifiers.
     */
    public match(code: string, index: number): IFunctionMatch | null {
        this.lengths ??= [...new Set([...this.entries.keys()].map((key) => key.length - 1))].sort((a, b) => b - a)

        for (const length of this.lengths) {
            if (index + length > code.length) continue

            const entry = this.entries.get(`$${code.slice(index, index + length).toLowerCase()}`)
            if (entry) return { ...entry, length }
        }

        return null
    }

    /** All registered functions, with each function listed once. */
    public get functions() {
        return [...new Set([...this.entries.values()].map((entry) => entry.fn))]
    }

    /** Suggests the closest name or alias when the input resembles a known function. */
    public suggest(name: string) {
        const key = closest(name, this.entries.keys())
        return key && this.entries.get(key)!.spelling
    }
}
