import { NextRequest, NextResponse } from 'next/server';

export async function GET(_request: NextRequest) {
  // Check all environment variables that start with SUPABASE or NEXT_PUBLIC_SUPABASE
  const allEnvVars = Object.keys(process.env)
    .filter(key => key.includes('SUPABASE'))
    .reduce((acc, key) => {
      acc[key] = process.env[key] ? 
        (key.includes('KEY') ? `${process.env[key]?.substring(0, 20)}...` : 'SET') 
        : 'NOT SET';
      return acc;
    }, {} as Record<string, string>);

  // Specifically check what the portfolio page needs
  const portfolioRequirements = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || 'MISSING',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'MISSING',
  };

  // Test if we can create a Supabase client
  let supabaseClientTest = 'NOT TESTED';
  try {
    const { createClient } = require('@supabase/supabase-js');
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      const client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      );
      supabaseClientTest = client ? 'CLIENT CREATED' : 'CLIENT FAILED';
    } else {
      supabaseClientTest = 'MISSING ENV VARS';
    }
  } catch (error) {
    supabaseClientTest = `ERROR: ${error}`;
  }

  return NextResponse.json({
    allSupabaseVars: allEnvVars,
    portfolioRequirements,
    supabaseClientTest,
    rawCheck: {
      url: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      urlLength: process.env.NEXT_PUBLIC_SUPABASE_URL?.length || 0,
      anonKeyLength: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.length || 0
    }
  });
}