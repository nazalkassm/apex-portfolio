import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    OPENROUTER_MODE: process.env.OPENROUTER_MODE || 'not set',
    hasApiKey: !!process.env.OPENROUTER_API_KEY,
    NODE_ENV: process.env.NODE_ENV,
  });
}