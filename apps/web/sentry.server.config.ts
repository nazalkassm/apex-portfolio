import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN || '',

  // Adjust this value in production, or use tracesSampler for greater control
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false,

  // Capture unhandled promise rejections
  integrations: [
    Sentry.captureConsoleIntegration({
      levels: ['error', 'warn'],
    }),
  ],

  // Filter transactions
  beforeSendTransaction(transaction, _hint) {
    // Don't send health check transactions
    if (transaction.transaction === 'GET /api/health') {
      return null;
    }
    
    return transaction;
  },

  beforeSend(event, _hint) {
    // Filter out sensitive data
    if (event.request?.data) {
      // Remove any potential API keys or secrets
      const data = event.request.data as Record<string, any>;
      if (typeof data === 'object' && data !== null) {
        const sensitiveKeys = ['password', 'token', 'apiKey', 'secret', 'authorization'];
        sensitiveKeys.forEach(key => {
          if (key in data) {
            data[key] = '[REDACTED]';
          }
        });
      }
    }
    
    // Don't send events in development
    if (process.env.NODE_ENV === 'development') {
      console.log('Sentry Event (dev):', event);
      return null;
    }
    
    return event;
  },
});