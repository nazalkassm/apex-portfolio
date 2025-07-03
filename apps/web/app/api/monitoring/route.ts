import { NextRequest, NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';

// This is the tunnel route for Sentry to bypass ad blockers
export async function POST(request: NextRequest) {
  try {
    const envelope = await request.text();
    const piece = envelope.split('\n')[0];
    if (!piece) {
      throw new Error('Invalid envelope format');
    }
    const header = JSON.parse(piece);
    const dsn = new URL(header.dsn);
    const project_id = dsn.pathname.replace('/', '');
    
    if (project_id !== process.env.SENTRY_PROJECT_ID) {
      throw new Error('Invalid project ID');
    }
    
    const upstream_sentry_url = `https://${dsn.host}/api/${project_id}/envelope/`;
    
    const response = await fetch(upstream_sentry_url, {
      method: 'POST',
      body: envelope,
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
      },
    });
    
    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
    });
  } catch (error) {
    Sentry.captureException(error);
    return NextResponse.json({ error: 'Failed to proxy to Sentry' }, { status: 500 });
  }
}