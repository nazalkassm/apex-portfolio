export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Import Datadog tracer for server-side
    await import('./lib/datadog');
    
    // Import Sentry for server-side
    await import('./sentry.server.config');
  }
}