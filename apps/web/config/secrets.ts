interface Config {
  openrouter: {
    apiKey: string | undefined;
    isConfigured: boolean;
  };
  supabase: {
    serviceKey: string | undefined;
    url: string | undefined;
    isConfigured: boolean;
  };
}

export const config: Config = {
  openrouter: {
    apiKey: process.env.OPENROUTER_API_KEY,
    get isConfigured() {
      return Boolean(this.apiKey);
    }
  },
  supabase: {
    serviceKey: process.env.SUPABASE_SERVICE_KEY,
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    get isConfigured() {
      return Boolean(this.serviceKey && this.url);
    }
  }
};

// Validate on startup (only in production)
if (process.env.NODE_ENV === 'production') {
  if (!config.openrouter.isConfigured) {
    throw new Error('Missing required environment variable: OPENROUTER_API_KEY');
  }
  if (!config.supabase.isConfigured) {
    throw new Error('Missing required Supabase environment variables');
  }
}

// Type-safe secret access
export function getOpenRouterKey(): string {
  if (!config.openrouter.apiKey) {
    throw new Error('OpenRouter API key not configured');
  }
  return config.openrouter.apiKey;
}

export function getSupabaseServiceKey(): string {
  if (!config.supabase.serviceKey) {
    throw new Error('Supabase service key not configured');
  }
  return config.supabase.serviceKey;
}