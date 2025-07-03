import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      sectionId,
      sectionType,
      rating,
      metadata,
      timestamp,
      userAgent,
    } = body;

    // Get user ID from session if available
    const userId = request.headers.get('x-user-id') || null;

    const { data, error } = await supabase
      .from('feedback')
      .insert({
        section_id: sectionId,
        section_type: sectionType,
        rating,
        user_id: userId,
        metadata,
        created_at: timestamp,
        user_agent: userAgent,
      })
      .select()
      .single();

    if (error) {
      console.error('Error inserting feedback:', error);
      return NextResponse.json({ error: 'Failed to save feedback' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Error processing feedback:', error);
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}