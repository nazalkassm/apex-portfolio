import { NextRequest, NextResponse } from 'next/server';

export async function GET(_request: NextRequest) {
  const envCheck = {
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY ? 
      `${process.env.OPENROUTER_API_KEY.substring(0, 10)}...` : 'NOT SET',
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ? 'SET' : 'NOT SET',
    SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY ? 
      `${process.env.SUPABASE_SERVICE_KEY.substring(0, 10)}...` : 'NOT SET',
    NODE_ENV: process.env.NODE_ENV
  };

  return NextResponse.json(envCheck);
}