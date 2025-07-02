/**
 * Demo script showing how to use the OpenRouter client
 * 
 * To run this demo:
 * 1. Set your OPENROUTER_API_KEY in .env
 * 2. Run: pnpm tsx packages/shared/demo.ts
 */

import { config } from 'dotenv';
import { route } from './src/router';

// Load environment variables
config();

async function demoAutoRouting() {
  console.log('🚀 OpenRouter Auto Routing Demo\n');

  // Check if API key is set
  if (!process.env.OPENROUTER_API_KEY) {
    console.error('❌ Error: OPENROUTER_API_KEY not set in environment');
    console.log('Please set your OpenRouter API key in .env file');
    console.log('Get your key at: https://openrouter.ai/keys\n');
    return;
  }

  try {
    // Example 1: Auto routing (let OpenRouter decide)
    console.log('1️⃣ Auto Routing Example:');
    console.log('Sending query without specifying a model...\n');
    
    const autoResponse = await route({
      messages: [
        { role: 'user', content: 'What is 2+2? Answer in one word.' }
      ],
      max_tokens: 10,
    });

    console.log('Response:', autoResponse.data.choices[0].message?.content);
    console.log('Model used:', autoResponse.data.model);
    console.log('---\n');

    // Example 2: Role-based routing
    console.log('2️⃣ Role-based Routing Example:');
    console.log('Using analyzer role...\n');
    
    const analyzerResponse = await route({
      messages: [
        { role: 'user', content: 'Analyze the sentiment: "I love this product!"' }
      ],
      max_tokens: 50,
    }, {
      role: 'analyzer'
    });

    console.log('Response:', analyzerResponse.data.choices[0].message?.content);
    console.log('Model used:', analyzerResponse.data.model);
    console.log('---\n');

    // Example 3: Model hint
    console.log('3️⃣ Model Hint Example:');
    console.log('Hinting to use Claude Sonnet...\n');
    
    const hintResponse = await route({
      messages: [
        { role: 'user', content: 'Write a haiku about coding' }
      ],
      max_tokens: 100,
    }, {
      modelHint: 'anthropic/claude-3-sonnet'
    });

    console.log('Response:', hintResponse.data.choices[0].message?.content);
    console.log('Model used:', hintResponse.data.model);
    console.log('---\n');

    // Example 4: Strategist with override
    console.log('4️⃣ Strategist Override Example:');
    console.log('Using strategist role with Claude Opus override...\n');
    
    const strategistResponse = await route({
      messages: [
        { role: 'user', content: 'What should be our Q1 product strategy?' }
      ],
      max_tokens: 150,
    }, {
      role: 'strategist',
      agentOverride: 'anthropic/claude-3-opus'
    });

    console.log('Response:', strategistResponse.data.choices[0].message?.content);
    console.log('Model used:', strategistResponse.data.model);
    console.log('---\n');

    console.log('✅ Demo completed successfully!');
    console.log('\nKey Features Demonstrated:');
    console.log('- Auto routing (OpenRouter selects best model)');
    console.log('- Role-based model selection');
    console.log('- Model hints for preferences');
    console.log('- Strategist override capability');
    console.log('- Automatic fallback on high latency (not shown in demo)');

  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.response?.data) {
      console.error('API Error:', error.response.data);
    }
    console.log('\nTroubleshooting:');
    console.log('1. Ensure your OPENROUTER_API_KEY is valid');
    console.log('2. Check your internet connection');
    console.log('3. Verify you have credits on OpenRouter');
  }
}

// Run the demo
demoAutoRouting();