import { Langfuse } from 'langfuse';
export declare function resetLangfuseInstance(): void;
export declare const langfuse: Langfuse;
export declare function withRelease<T extends {
    tags?: string[] | null;
}>(span: T): T;
export declare const trace: typeof langfuse.trace;
export declare const generation: (...args: Parameters<Langfuse["generation"]>) => import("langfuse").LangfuseGenerationClient;
export declare const flushAsync: () => Promise<void>;
//# sourceMappingURL=tracing.d.ts.map