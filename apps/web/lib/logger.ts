const sensitivePatterns = [
  /sk-[a-zA-Z0-9]{32,}/g,  // API keys
  /key_[a-zA-Z0-9]{32,}/g,  // Service keys
  /[a-zA-Z0-9]{32,}_[a-zA-Z0-9]{8,}/g,  // Tokens
  /supabase_[a-zA-Z0-9]{32,}/g,  // Supabase keys
  /Bearer\s+[a-zA-Z0-9\-._~+\/]+=*/g,  // Bearer tokens
];

export function sanitizeLog(message: unknown): string {
  let sanitized = String(message);
  sensitivePatterns.forEach(pattern => {
    sanitized = sanitized.replace(pattern, '[REDACTED]');
  });
  return sanitized;
}

export const logger = {
  log: (msg: unknown) => console.log(sanitizeLog(msg)),
  error: (msg: unknown) => console.error(sanitizeLog(msg)),
  warn: (msg: unknown) => console.warn(sanitizeLog(msg)),
  info: (msg: unknown) => console.info(sanitizeLog(msg)),
  debug: (msg: unknown) => {
    if (process.env.NODE_ENV === 'development') {
      console.debug(sanitizeLog(msg));
    }
  }
};