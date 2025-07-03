// Run this with: node debug-env.js
const dotenv = require('dotenv');
const path = require('path');

console.log('Current directory:', process.cwd());

// Try to load from root
const rootResult = dotenv.config({ path: path.join(__dirname, '.env.local') });
console.log('\nRoot .env.local load result:', rootResult.error ? 'ERROR' : 'SUCCESS');
if (rootResult.error) {
  console.log('Error:', rootResult.error.message);
} else {
  console.log('Loaded vars:', Object.keys(rootResult.parsed || {}).join(', '));
}

// Check what's in process.env
console.log('\nEnvironment variables check:');
console.log('OPENROUTER_API_KEY:', process.env.OPENROUTER_API_KEY ? 'SET (starts with ' + process.env.OPENROUTER_API_KEY.substring(0, 10) + '...)' : 'NOT SET');
console.log('NEXT_PUBLIC_SUPABASE_URL:', process.env.NEXT_PUBLIC_SUPABASE_URL ? 'SET' : 'NOT SET');
console.log('SUPABASE_SERVICE_KEY:', process.env.SUPABASE_SERVICE_KEY ? 'SET (starts with ' + process.env.SUPABASE_SERVICE_KEY.substring(0, 10) + '...)' : 'NOT SET');