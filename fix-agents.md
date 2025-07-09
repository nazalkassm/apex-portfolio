# Agent Configuration Fix

## Issue
The agents are failing because they're configured to use models that aren't available:
- Strategist: `anthropic/claude-3-opus` (not available on OpenRouter)
- Copywriter: `openai/o3-pro` (requires BYOK - Bring Your Own Key)

## Solution
Update the model hints to use available models. Here are the recommended changes:

### Option 1: Use Google Gemini 2.5 Pro (Best for reasoning)
- Strategist: `google/gemini-2.5-pro`
- Copywriter: `google/gemini-2.5-pro`
- Designer: `openai/gpt-4o`

### Option 2: Use OpenAI GPT-4o (Widely available)
- Strategist: `openai/gpt-4o`
- Copywriter: `openai/gpt-4o`
- Designer: `openai/gpt-4o`

### Option 3: Use free models for testing
- Strategist: `google/gemini-2.5-flash`
- Copywriter: `mistralai/mistral-small-3.2-24b-instruct:free`
- Designer: `openai/gpt-4o` or `google/gemini-2.5-flash`

## Files to Update

1. `/packages/agents/src/strategist.ts` - Line 149
2. `/packages/agents/src/copywriter.ts` - Line 332
3. `/packages/agents/src/designer.ts` - Check modelHint

## Quick Fix Commands

```bash
# Update strategist to use Gemini 2.5 Pro
sed -i "s/anthropic\/claude-3-opus/google\/gemini-2.5-pro/g" packages/agents/src/strategist.ts

# Update copywriter to use GPT-4o
sed -i "s/openai\/o3-pro/openai\/gpt-4o/g" packages/agents/src/copywriter.ts
```

## Testing
After updating, test with:
```bash
curl -X POST https://apex-portfolio-nine.vercel.app/api/agents/run \
  -H "Content-Type: application/json" \
  -d '{"jobId":"YOUR_JOB_ID"}'
```