import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  // Test if we can create a client and query
  let testResult = { success: false, error: '' };
  
  if (supabaseUrl && serviceKey) {
    try {
      const supabase = createClient(supabaseUrl, serviceKey);
      
      // Try a simple query
      const { data, error } = await supabase
        .from('prompts')
        .select('count')
        .limit(1);
      
      if (error) {
        testResult.error = `Query failed: ${error.message}`;
      } else {
        testResult.success = true;
      }
    } catch (e) {
      testResult.error = e instanceof Error ? e.message : 'Unknown error';
    }
  } else {
    testResult.error = 'Missing configuration';
  }
  
  return NextResponse.json({
    serviceKey: {
      provided: serviceKey || 'NOT SET',
      firstChar: serviceKey?.[0] || 'NONE',
      secondChar: serviceKey?.[1] || 'NONE',
      thirdChar: serviceKey?.[2] || 'NONE',
      length: serviceKey?.length || 0,
      startsWithE: serviceKey?.[0] === 'e',
      startsWithEy: serviceKey?.substring(0, 2) === 'ey',
      startsWithEyJ: serviceKey?.substring(0, 3) === 'eyJ',
    },
    expectedKey: {
      firstThreeChars: 'eyJ',
      length: 219
    },
    testResult,
    instructions: serviceKey?.[0] !== 'e' ? 
      'The service key is missing the first letter "e". In Vercel, make sure the key starts with "eyJ", not "yJ"' : 
      'Key format looks correct'
  });
}