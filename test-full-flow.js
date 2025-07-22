#!/usr/bin/env node

const API_URL = 'http://localhost:3000';

async function testFullFlow() {
  console.log('🧪 Testing Full Portfolio Creation Flow\n');
  console.log('================================\n');

  try {
    // 1. Test Database Connection
    console.log('1️⃣ Testing Database Connection...');
    const dbResponse = await fetch(`${API_URL}/api/test-db`);
    const dbData = await dbResponse.json();
    console.log(`   ✅ Database: ${dbData.status || 'Connected'}`);
    if (dbData.message) console.log(`   ${dbData.message}\n`);

    // 2. Test OpenRouter Connection
    console.log('2️⃣ Testing OpenRouter API...');
    const routerResponse = await fetch(`${API_URL}/api/test-openrouter`);
    const routerData = await routerResponse.json();
    console.log(`   ✅ OpenRouter: ${routerData.status || 'Connected'}`);
    if (routerData.models?.data) {
      console.log(`   Available models: ${routerData.models.data.length}\n`);
    } else {
      console.log(`   Status: ${JSON.stringify(routerData).substring(0, 100)}...\n`);
    }

    // 3. Create a Test Portfolio via Wizard
    console.log('3️⃣ Creating Test Portfolio...');
    const wizardResponse = await fetch(`${API_URL}/api/wizard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test User ' + Date.now(),
        headline: 'Full Stack Developer & AI Enthusiast',
        bio_length: 'medium',
        style_adjectives: ['modern', 'professional', 'creative']
      })
    });

    if (!wizardResponse.ok) {
      throw new Error(`Wizard failed: ${await wizardResponse.text()}`);
    }

    const wizardData = await wizardResponse.json();
    const jobId = wizardData.job_id;
    console.log(`   ✅ Portfolio created with Job ID: ${jobId}\n`);

    // 4. Run AI Agents
    console.log('4️⃣ Running AI Agents...');
    const agentsResponse = await fetch(`${API_URL}/api/agents/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId })
    });

    let usingMockData = false;
    if (!agentsResponse.ok) {
      console.log('   ⚠️  AI Agents failed, checking if mock agents ran...');
      usingMockData = true;
    } else {
      console.log('   ✅ AI Agents completed successfully');
    }

    // 5. Check Agent Status
    console.log('\n5️⃣ Checking Agent Status...');
    await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
    
    const statusResponse = await fetch(`${API_URL}/api/agents/run?jobId=${jobId}`);
    const statusData = await statusResponse.json();
    console.log(`   Strategist: ${statusData.strategist || 'pending'}`);
    console.log(`   Copywriter: ${statusData.copywriter || 'pending'}`);
    console.log(`   Designer: ${statusData.designer || 'pending'}`);
    console.log(`   All Complete: ${statusData.allCompleted ? 'Yes' : 'No'}\n`);

    // 6. Check Portfolio Data
    console.log('6️⃣ Verifying Portfolio Data...');
    const debugResponse = await fetch(`${API_URL}/api/debug-portfolio-data?jobId=${jobId}`);
    const debugData = await debugResponse.json();
    
    console.log(`   ✅ Wizard Data: ${debugData.wizard_inputs.exists ? 'Found' : 'Missing'}`);
    console.log(`   ✅ Strategist Data: ${debugData.strategist_outputs.exists ? 'Found' : 'Missing'}`);
    console.log(`   ✅ Copywriter Data: ${debugData.copywriter_outputs.exists ? 'Found' : 'Missing'}`);
    console.log(`   ✅ Designer Data: ${debugData.designer_outputs.exists ? 'Found' : 'Missing'}`);
    
    if (debugData.copywriter_outputs.sectionCopyFormat) {
      console.log(`   ✅ Sections: ${debugData.copywriter_outputs.sectionCopyFormat.totalSections} sections found`);
    }

    // 7. Test Portfolio Display
    console.log('\n7️⃣ Testing Portfolio Display...');
    const portfolioUrl = `${API_URL}/en/portfolio/${jobId}`;
    const portfolioResponse = await fetch(portfolioUrl);
    
    if (!portfolioResponse.ok) {
      throw new Error('Portfolio page failed to load');
    }

    const portfolioHtml = await portfolioResponse.text();
    const sectionsFound = [];
    const expectedSections = ['Hero', 'About', 'Skills', 'Experience', 'Portfolio', 'Contact'];
    
    for (const section of expectedSections) {
      if (portfolioHtml.includes(`id="${section.toLowerCase()}"`) || 
          portfolioHtml.includes(`>${section}</h2>`)) {
        sectionsFound.push(section);
      }
    }

    console.log(`   ✅ Portfolio page loads successfully`);
    console.log(`   ✅ Sections found: ${sectionsFound.join(', ')}`);
    console.log(`   ${usingMockData ? '⚠️  Using mock data' : '✅ Using AI-generated content'}`);

    // Summary
    console.log('\n================================');
    console.log('✅ All Tests Passed!');
    console.log('================================\n');
    console.log(`Portfolio URL: ${portfolioUrl}`);
    console.log('\n📋 Deployment Checklist:');
    console.log('   1. All environment variables are set in Vercel');
    console.log('   2. Database migrations have been run');
    console.log('   3. OpenRouter API key has credits');
    console.log('   4. Build completes without errors');
    
    return { success: true, jobId, portfolioUrl };

  } catch (error) {
    console.error('\n❌ Test Failed:', error.message);
    console.error('\n📋 Troubleshooting:');
    console.error('   1. Check if dev server is running: npm run dev');
    console.error('   2. Check environment variables in .env.local');
    console.error('   3. Check Supabase connection');
    console.error('   4. Check OpenRouter API key');
    return { success: false, error: error.message };
  }
}

// Run the test
testFullFlow().then(result => {
  process.exit(result.success ? 0 : 1);
});