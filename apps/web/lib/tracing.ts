import { Langfuse } from 'langfuse';

// Lazy initialization to support testing
let langfuseInstance: Langfuse | null = null;

function getLangfuse(): Langfuse {
  if (!langfuseInstance) {
    langfuseInstance = new Langfuse({
      publicKey: process.env.LANGFUSE_PUBLIC_KEY || '',
      secretKey: process.env.LANGFUSE_SECRET_KEY || '',
      baseUrl: process.env.LANGFUSE_BASE_URL || 'https://cloud.langfuse.com',
      enabled: process.env.NODE_ENV === 'production',
    });
  }
  return langfuseInstance;
}

// Export for testing purposes
export function resetLangfuseInstance(): void {
  langfuseInstance = null;
}

export const langfuse = getLangfuse();

// Helper function to add release tag to a span
export function withRelease<T extends { tags?: string[] | null }>(span: T): T {
  const releaseTag = process.env.RELEASE_TAG;
  
  if (!releaseTag) {
    return span;
  }

  // Add release tag to existing tags array or create new one
  const tags = [...(span.tags || [])];
  const releaseTagValue = `release:${releaseTag}`;
  
  if (!tags.includes(releaseTagValue)) {
    tags.push(releaseTagValue);
  }

  return {
    ...span,
    tags,
  };
}

// Custom trace function that automatically adds release tags
export const trace = <T = any>(params: any, callback?: (span: any) => T): T => {
  // Add release tag to trace params
  const paramsWithRelease = withRelease(params);
  
  const langfuseClient = getLangfuse();
  
  // Create the trace
  const traceResult = langfuseClient.trace(paramsWithRelease);
  
  if (callback && traceResult) {
    // Execute callback with trace and return its result
    return callback(traceResult);
  }
  
  return traceResult as any;
};

export const generation = (...args: Parameters<Langfuse['generation']>) => getLangfuse().generation(...args);

// Flush on serverless shutdown
export const flushAsync = () => getLangfuse().flushAsync();