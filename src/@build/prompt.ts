import { stdin, stdout } from "node:process"
import { createInterface } from "node:readline/promises"

/** Reads a single answer and releases the terminal even if the prompt is interrupted. */
export default async function prompt(question: string) {
    const input = createInterface({ input: stdin, output: stdout })
    try {
        return await input.question(question)
    } finally {
        input.close()
    }
}
