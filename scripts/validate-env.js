const required = [
  'OPENROUTER_API_KEY',
  'SUPABASE_SERVICE_KEY'
];

function validateEnv() {
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.error('❌ Missing environment variables:');
    missing.forEach(key => console.error(`   - ${key}`));
    process.exit(1);
  }
  
  // Validate format without exposing values
  if (process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY.startsWith('sk-')) {
    console.error('❌ Invalid OPENROUTER_API_KEY format');
    process.exit(1);
  }
  
  console.log('✅ All environment variables validated');
}

// Only validate in production builds
if (process.env.NODE_ENV === 'production' || process.env.VALIDATE_ENV === 'true') {
  validateEnv();
}

module.exports = { validateEnv };