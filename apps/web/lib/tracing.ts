import { Langfuse } from 'langfuse';

export const langfuse = new Langfuse({
  publicKey: process.env.LANGFUSE_PUBLIC_KEY || '',
  secretKey: process.env.LANGFUSE_SECRET_KEY || '',
  baseUrl: process.env.LANGFUSE_BASE_URL || 'https://cloud.langfuse.com',
  enabled: process.env.NODE_ENV === 'production',
});

export const trace = langfuse.trace.bind(langfuse);
export const observe = langfuse.observe.bind(langfuse);
export const generation = langfuse.generation.bind(langfuse);

// Flush on serverless shutdown
export const flushAsync = () => langfuse.flushAsync();