// Test script to verify portfolio display is working correctly
// Run with: node test-portfolio-display.js

async function waitForServer(baseUrl) {
  console.log('⏳ Waiting for server to be ready...');
  for (let i = 0; i < 30; i++) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response) { // Just check if we get any response
        const data = await response.json();
        console.log('✅ Server is responding! Health status:', data.status);
        return true;
      }
    } catch (e) {
      // Server not ready yet
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  console.log('❌ Server failed to start after 30 seconds');
  return false;
}

async function testPortfolioDisplay() {
  console.log('🔍 Testing Portfolio Display\n');
  
  const baseUrl = 'http://localhost:3000';
  
  // Wait for server to be ready
  const serverReady = await waitForServer(baseUrl);
  if (!serverReady) {
    console.log('Please start the dev server with: npm run dev');
    process.exit(1);
  }
  
  // 1. Check for existing portfolios
  console.log('\n1. Checking for existing portfolios...');
  try {
    const response = await fetch(`${baseUrl}/api/test-db`);
    if (!response.ok) {
      console.error('❌ Failed to connect to database');
      return;
    }
    
    // 2. Create a test portfolio if needed
    console.log('\n2. Creating test portfolio...');
    const wizardResponse = await fetch(`${baseUrl}/api/wizard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'John Doe',
        headline: 'Full Stack Developer & UI/UX Designer',
        bio_length: 'medium',
        style_adjectives: ['professional', 'creative', 'innovative'],
        services: ['Web Development', 'UI/UX Design', 'Mobile App Development'],
        email: 'john.doe@example.com'
      })
    });
    
    if (!wizardResponse.ok) {
      console.error('❌ Failed to create wizard input');
      const error = await wizardResponse.text();
      console.error('Error:', error);
      return;
    }
    
    const wizardData = await wizardResponse.json();
    console.log('Wizard response:', JSON.stringify(wizardData, null, 2));
    const jobId = wizardData.jobId || wizardData.job_id || wizardData.data?.job_id;
    console.log(`✅ Wizard input created with job ID: ${jobId}`);
    
    // 3. Run all agents
    console.log('\n3. Running all agents (strategist, copywriter, designer)...');
    const agentsResponse = await fetch(`${baseUrl}/api/agents/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId })
    });
    
    if (!agentsResponse.ok) {
      console.error('❌ Agents failed to run');
      const error = await agentsResponse.text();
      console.error('Error:', error);
      return;
    }
    
    console.log('⏳ Agents running...');
    
    // Poll for completion
    let agentsCompleted = false;
    for (let i = 0; i < 60; i++) { // Wait up to 60 seconds
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const statusResponse = await fetch(`${baseUrl}/api/agents/run?jobId=${jobId}`);
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        console.log(`Status: Strategist=${statusData.strategist}, Copywriter=${statusData.copywriter}, Designer=${statusData.designer}`);
        if (statusData.allCompleted) {
          agentsCompleted = true;
          console.log('✅ All agents completed successfully!');
          break;
        }
      }
    }
    
    if (!agentsCompleted) {
      console.error('❌ Agents did not complete in time');
      return;
    }
    
    // 4. Debug data check
    console.log('\n4. Checking debug data...');
    const debugResponse = await fetch(`${baseUrl}/api/debug-portfolio-data?jobId=${jobId}`);
    if (debugResponse.ok) {
      const debugData = await debugResponse.json();
      console.log('Debug data:', JSON.stringify(debugData, null, 2));
    } else {
      console.error('❌ Failed to get debug data');
    }
    
    // 5. Test portfolio display
    console.log('\n5. Testing portfolio display...');
    const portfolioUrl = `${baseUrl}/en/portfolio/${jobId}`;
    console.log(`Portfolio URL: ${portfolioUrl}`);
    
    // Fetch the portfolio page
    const portfolioResponse = await fetch(portfolioUrl);
    if (!portfolioResponse.ok) {
      console.error('❌ Failed to load portfolio page');
      const error = await portfolioResponse.text();
      console.error('Error:', error);
      return;
    }
    
    const portfolioHtml = await portfolioResponse.text();
    
    // Check for key elements
    console.log('\n✅ Portfolio page loaded successfully!');
    console.log('\nChecking for content sections:');
    
    const sections = ['About', 'Experience', 'Skills', 'Projects', 'Contact'];
    let allSectionsFound = true;
    
    for (const section of sections) {
      const sectionIdRegex = new RegExp(`id="${section.toLowerCase()}"`, 'i');
      const sectionHeadingRegex = new RegExp(`<h2[^>]*>${section}</h2>`, 'i');
      
      if (sectionIdRegex.test(portfolioHtml) || sectionHeadingRegex.test(portfolioHtml)) {
        console.log(`  ✅ ${section} section found`);
      } else {
        console.log(`  ❌ ${section} section NOT found`);
        allSectionsFound = false;
      }
    }
    
    // Check for name and headline
    if (portfolioHtml.includes('John Doe')) {
      console.log('\n✅ Name displayed correctly');
    } else {
      console.log('\n❌ Name NOT found');
    }
    
    if (portfolioHtml.includes('Full Stack Developer')) {
      console.log('✅ Headline displayed correctly');
    } else {
      console.log('❌ Headline NOT found');
    }
    
    // Check for style adjectives
    const adjectives = ['professional', 'creative', 'innovative'];
    let adjectivesFound = 0;
    for (const adj of adjectives) {
      if (portfolioHtml.includes(adj)) {
        adjectivesFound++;
      }
    }
    console.log(`✅ Style adjectives: ${adjectivesFound}/${adjectives.length} found`);
    
    if (allSectionsFound) {
      console.log('\n🎉 All sections are displaying correctly!');
    } else {
      console.log('\n⚠️  Some sections are missing. Check the copywriter outputs.');
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testPortfolioDisplay().catch(console.error);