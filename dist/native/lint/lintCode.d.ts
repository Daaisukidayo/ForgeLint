import { ArgType, NativeFunction } from "@tryforge/forgescript";
import { LintOutput } from "../../properties/output";
declare const _default: NativeFunction<[{
    name: string;
    description: string;
    rest: false;
    required: true;
    type: ArgType.String;
}, {
    name: string;
    description: string;
    rest: false;
    type: ArgType.Enum;
    enum: typeof LintOutput;
}], true>;
export default _default;
//# sourceMappingURL=lintCode.d.ts.map