# Complete Agent Setup Guide for Apex Portfolio

This guide will help you set up all agents (Strategist, Copywriter, Designer) and ensure they work properly.

## Prerequisites

1. **Supabase Database** - Already set up ✅
2. **OpenRouter API Key** - Needed for AI model access
3. **Database migrations** - Need to create agent tables

## Step 1: Set Up Environment Variables

Add these to your `.env.local` file in the `apps/web` directory:

```bash
# Existing variables (you should already have these)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Add these new variables for agents
OPENROUTER_API_KEY=your_openrouter_api_key
ANTHROPIC_API_KEY=your_anthropic_api_key  # Optional, if using Claude directly
```

### Getting API Keys:

1. **OpenRouter API Key**: 
   - Sign up at https://openrouter.ai/
   - Go to https://openrouter.ai/keys
   - Create a new API key
   - Add credits to your account ($5-10 is enough for testing)

2. **Supabase Service Role Key**:
   - Go to your Supabase project settings
   - Navigate to API settings
   - Copy the "service_role" key (keep this secret!)

## Step 2: Create Database Tables

Create a migration file to set up the agent tables:

```sql
-- Create strategist_outputs table
CREATE TABLE IF NOT EXISTS strategist_outputs (
  id BIGSERIAL PRIMARY KEY,
  wizard_input_id BIGINT REFERENCES wizard_inputs(id) ON DELETE CASCADE,
  job_id UUID NOT NULL,
  sections TEXT[] NOT NULL DEFAULT '{}',
  seo_keywords TEXT[] NOT NULL DEFAULT '{}',
  model_used TEXT NOT NULL,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  total_tokens INTEGER,
  latency_ms INTEGER,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create copywriter_outputs table
CREATE TABLE IF NOT EXISTS copywriter_outputs (
  id BIGSERIAL PRIMARY KEY,
  strategist_output_id BIGINT REFERENCES strategist_outputs(id) ON DELETE CASCADE,
  job_id UUID NOT NULL,
  section_copy JSONB NOT NULL,
  og_title TEXT,
  og_description TEXT,
  og_image_prompt TEXT,
  model_used TEXT,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  total_tokens INTEGER,
  latency_ms INTEGER,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create designer_outputs table
CREATE TABLE IF NOT EXISTS designer_outputs (
  id BIGSERIAL PRIMARY KEY,
  copywriter_output_id BIGINT REFERENCES copywriter_outputs(id) ON DELETE CASCADE,
  job_id UUID NOT NULL,
  color_palette JSONB NOT NULL,
  typography JSONB NOT NULL,
  layout_recommendations JSONB NOT NULL,
  model_used TEXT,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  total_tokens INTEGER,
  latency_ms INTEGER,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_strategist_outputs_job_id ON strategist_outputs(job_id);
CREATE INDEX idx_strategist_outputs_wizard_input_id ON strategist_outputs(wizard_input_id);
CREATE INDEX idx_copywriter_outputs_job_id ON copywriter_outputs(job_id);
CREATE INDEX idx_copywriter_outputs_strategist_output_id ON copywriter_outputs(strategist_output_id);
CREATE INDEX idx_designer_outputs_job_id ON designer_outputs(job_id);
CREATE INDEX idx_designer_outputs_copywriter_output_id ON designer_outputs(copywriter_output_id);

-- Enable RLS
ALTER TABLE strategist_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE copywriter_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE designer_outputs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies (allows service role full access)
CREATE POLICY "Service role can manage strategist_outputs" ON strategist_outputs
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

CREATE POLICY "Service role can manage copywriter_outputs" ON copywriter_outputs
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');

CREATE POLICY "Service role can manage designer_outputs" ON designer_outputs
  FOR ALL USING (auth.jwt() ->> 'role' = 'service_role');
```

### To apply the migration:

1. Go to your Supabase Dashboard
2. Navigate to SQL Editor
3. Paste the above SQL and run it
4. Verify tables were created in Table Editor

## Step 3: Update Agent Code

The agents need to be updated to handle environment variables properly. Create this updated version:

```typescript
// apps/web/lib/agent-runner.ts
import { createClient } from '@supabase/supabase-js';
import { route } from '@apex-portfolio/shared';
import { z } from 'zod';

const strategistOutputSchema = z.object({
  sections: z.array(z.string()),
  seo_keywords: z.array(z.string()),
});

const sectionCopySchema = z.record(z.object({
  headline: z.string().optional(),
  subheadline: z.string().optional(),
  content: z.string(),
}));

const colorPaletteSchema = z.object({
  primary: z.string(),
  secondary: z.string(),
  accent: z.string(),
  background: z.string().optional(),
  text: z.string().optional(),
});

export async function runAllAgents(jobId: string) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // 1. Run Strategist
  const strategistResult = await runStrategist(supabase, jobId);
  if (!strategistResult) throw new Error('Strategist failed');

  // 2. Run Copywriter
  const copywriterResult = await runCopywriter(supabase, jobId, strategistResult);
  if (!copywriterResult) throw new Error('Copywriter failed');

  // 3. Run Designer
  const designerResult = await runDesigner(supabase, jobId, copywriterResult);
  if (!designerResult) throw new Error('Designer failed');

  return {
    strategist: strategistResult,
    copywriter: copywriterResult,
    designer: designerResult,
  };
}

async function runStrategist(supabase: any, jobId: string) {
  // Fetch wizard data
  const { data: wizardData } = await supabase
    .from('wizard_inputs')
    .select('*')
    .eq('job_id', jobId)
    .single();

  if (!wizardData) return null;

  // Generate content with AI
  const prompt = `You are a strategic portfolio architect. Create an optimal site structure and SEO strategy for:
  - Name: ${wizardData.name}
  - Headline: ${wizardData.headline}
  - Style: ${wizardData.style_adjectives.join(', ')}
  
  Return sections and seo_keywords arrays.`;

  const response = await route({
    prompt,
    temperature: 0.7,
    response_model: strategistOutputSchema,
  });

  // Save to database
  const { data } = await supabase
    .from('strategist_outputs')
    .insert({
      wizard_input_id: wizardData.id,
      job_id: jobId,
      sections: response.object.sections,
      seo_keywords: response.object.seo_keywords,
      model_used: 'claude-3-5-sonnet-20241022',
      retry_count: 0,
    })
    .select()
    .single();

  return data;
}

async function runCopywriter(supabase: any, jobId: string, strategistData: any) {
  // Similar implementation for copywriter
  // ... (implement based on the pattern above)
}

async function runDesigner(supabase: any, jobId: string, copywriterData: any) {
  // Similar implementation for designer
  // ... (implement based on the pattern above)
}
```

## Step 4: Create API Endpoint

Create an API endpoint that orchestrates all agents:

```typescript
// apps/web/app/api/agents/run/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { runAllAgents } from '@/lib/agent-runner';

export async function POST(request: NextRequest) {
  try {
    const { jobId } = await request.json();
    
    if (!jobId) {
      return NextResponse.json({ error: 'Job ID required' }, { status: 400 });
    }

    // Check environment variables
    if (!process.env.OPENROUTER_API_KEY) {
      return NextResponse.json({ 
        error: 'OpenRouter API key not configured',
        hint: 'Add OPENROUTER_API_KEY to your .env.local file'
      }, { status: 500 });
    }

    const results = await runAllAgents(jobId);
    
    return NextResponse.json({
      success: true,
      jobId,
      results,
      portfolioUrl: `/portfolio/${jobId}`
    });
  } catch (error) {
    console.error('Agent orchestration error:', error);
    return NextResponse.json({ 
      error: 'Failed to run agents',
      details: error instanceof Error ? error.message : String(error)
    }, { status: 500 });
  }
}
```

## Step 5: Test Script

Create a test script to verify everything works:

```bash
#!/bin/bash
# test-agents.sh

echo "🚀 Testing Agent Setup"

# 1. Create a portfolio with wizard
echo "📝 Creating portfolio..."
RESPONSE=$(curl -s -X POST http://localhost:3000/api/wizard \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Developer",
    "headline": "Full Stack Developer | AI Enthusiast",
    "bio_length": "medium",
    "style_adjectives": ["modern", "professional"]
  }')

JOB_ID=$(echo $RESPONSE | grep -o '"job_id":"[^"]*' | cut -d'"' -f4)
echo "✅ Created portfolio with job_id: $JOB_ID"

# 2. Run agents
echo "🤖 Running agents..."
AGENT_RESPONSE=$(curl -s -X POST http://localhost:3000/api/agents/run \
  -H "Content-Type: application/json" \
  -d "{\"jobId\": \"$JOB_ID\"}")

echo "✅ Agent response: $AGENT_RESPONSE"

# 3. Check portfolio
echo "🌐 Portfolio URL: http://localhost:3000/portfolio/$JOB_ID"
```

## Step 6: Verify Setup

Run these commands to verify everything is working:

```bash
# 1. Check environment variables
grep -E "OPENROUTER|SUPABASE" apps/web/.env.local

# 2. Build packages
pnpm build:packages

# 3. Start dev server
pnpm dev

# 4. Run test script
chmod +x test-agents.sh
./test-agents.sh
```

## Troubleshooting

### Common Issues:

1. **"relation does not exist" error**
   - Run the SQL migration in Supabase Dashboard
   - Verify tables exist in Table Editor

2. **"API key not found" error**
   - Add OPENROUTER_API_KEY to .env.local
   - Restart the dev server after adding env vars

3. **"Failed to generate content" error**
   - Check OpenRouter account has credits
   - Verify API key is correct
   - Check model availability

4. **"Module not found" errors**
   - Run `pnpm install`
   - Build packages: `pnpm build:packages`

## Next Steps

Once everything is working:

1. Create more sophisticated prompts for each agent
2. Add error handling and retries
3. Implement progress tracking
4. Add webhook notifications
5. Create admin dashboard to monitor agent runs

The agents will generate:
- **Strategist**: Site structure and SEO keywords
- **Copywriter**: Content for each section
- **Designer**: Color palette and design system

This creates a complete portfolio with AI-generated content optimized for the user's style and industry.