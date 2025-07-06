import { NextResponse } from 'next/server';

export async function GET() {
  const config = {
    supabase: {
      url: {
        isSet: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
        firstChars: process.env.NEXT_PUBLIC_SUPABASE_URL?.substring(0, 30),
        lastChars: process.env.NEXT_PUBLIC_SUPABASE_URL?.slice(-10),
        length: process.env.NEXT_PUBLIC_SUPABASE_URL?.length,
        includesSpace: process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(' '),
        includesNewline: process.env.NEXT_PUBLIC_SUPABASE_URL?.includes('\n'),
        startsWithHttps: process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith('https://'),
        raw: JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_URL),
      },
      anonKey: {
        isSet: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        length: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.length,
      },
      serviceKey: {
        isSet: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
        firstChars: process.env.SUPABASE_SERVICE_ROLE_KEY?.substring(0, 30),
        length: process.env.SUPABASE_SERVICE_ROLE_KEY?.length,
        looksLikeJWT: process.env.SUPABASE_SERVICE_ROLE_KEY?.startsWith('eyJ'),
      }
    },
    siteUrl: {
      isSet: !!process.env.NEXT_PUBLIC_SITE_URL,
      value: process.env.NEXT_PUBLIC_SITE_URL,
    },
    openRouter: {
      isSet: !!process.env.OPENROUTER_API_KEY,
    },
    vercel: {
      env: process.env.VERCEL_ENV,
      url: process.env.VERCEL_URL,
    }
  };

  // Try to validate the URL
  let urlValidation = { valid: false, error: '' };
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    try {
      new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
      urlValidation.valid = true;
    } catch (e) {
      urlValidation.error = e instanceof Error ? e.message : 'Unknown error';
    }
  }

  return NextResponse.json({
    config,
    urlValidation,
    hint: 'If URL is invalid, check for extra spaces, newlines, or quotes in Vercel environment variables'
  });
}