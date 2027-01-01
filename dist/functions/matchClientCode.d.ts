import type { ForgeClient } from "@tryforge/forgescript";
import { type IEmbedded } from "./embedded";
/** Matches each registered command or function to one source literal per check. */
export declare function matchClientCode(client: ForgeClient): Generator<{
    path: string | null;
    embedded: IEmbedded | undefined;
    source: {
        text: string;
        starts: number[];
        codes: IEmbedded[];
    } | null | undefined;
    code: string;
    label: string;
    event?: {
        type: string;
        events: Set<string>;
    };
    custom?: boolean;
}, void, unknown>;
//# sourceMappingURL=matchClientCode.d.ts.map