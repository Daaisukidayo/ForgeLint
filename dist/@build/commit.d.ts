export declare function parseMessage(input: string): {
    message: string;
    hide: boolean;
};
export declare function commit(input: string, message: string, hide: boolean, { git, shown, npm }?: {
    git: (...args: string[]) => string | null;
    shown: (...args: string[]) => void;
    npm: (script: string, branch: string) => void;
}): void;
//# sourceMappingURL=commit.d.ts.map