// Using built-in fetch (Node.js 18+)

async function debugPortfolio() {
  console.log('🔍 Debugging Portfolio Issues\n');
  
  const baseUrl = 'http://localhost:3000';
  
  // 1. Test database connection
  console.log('1. Testing database connection...');
  try {
    const dbResponse = await fetch(`${baseUrl}/api/test-db`);
    const dbData = await dbResponse.json();
    console.log('Database status:', JSON.stringify(dbData, null, 2));
  } catch (error) {
    console.error('❌ Database test failed:', error.message);
  }
  
  // 2. Get debug portfolio info
  console.log('\n2. Getting portfolio debug info...');
  try {
    const debugResponse = await fetch(`${baseUrl}/api/debug-portfolio`);
    const debugData = await debugResponse.json();
    console.log('Debug info:', JSON.stringify(debugData, null, 2));
  } catch (error) {
    console.error('❌ Debug info failed:', error.message);
  }
  
  // 3. Check for any existing jobs
  console.log('\n3. Checking for sample job IDs...');
  const sampleJobIds = ['test-job-id', 'sample-portfolio', 'demo-123'];
  
  for (const jobId of sampleJobIds) {
    try {
      const checkResponse = await fetch(`${baseUrl}/api/check-job?jobId=${jobId}`);
      const checkData = await checkResponse.json();
      
      if (checkData.exists && checkData.exists.wizard_inputs) {
        console.log(`✅ Found job: ${jobId}`);
        console.log(`   Portfolio URL: ${baseUrl}${checkData.portfolioUrls.correct}`);
      } else {
        console.log(`❌ Job not found: ${jobId}`);
      }
    } catch (error) {
      console.error(`❌ Error checking job ${jobId}:`, error.message);
    }
  }
  
  // 4. Create a test portfolio
  console.log('\n4. Creating a test portfolio...');
  try {
    const wizardResponse = await fetch(`${baseUrl}/api/wizard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Portfolio',
        headline: 'Testing Portfolio Display',
        bio_length: 'medium',
        style_adjectives: ['professional', 'creative', 'innovative'],
        services: ['Web Development', 'UI/UX Design'],
        email: 'test@example.com'
      })
    });
    
    if (wizardResponse.ok) {
      const wizardData = await wizardResponse.json();
      console.log('✅ Test portfolio created!');
      console.log(`   Job ID: ${wizardData.jobId}`);
      console.log(`   Portfolio URL: ${baseUrl}/en/portfolio/${wizardData.jobId}`);
    } else {
      const errorData = await wizardResponse.json();
      console.error('❌ Failed to create test portfolio:', errorData);
    }
  } catch (error) {
    console.error('❌ Error creating test portfolio:', error.message);
  }
}

// Run with proper error handling
debugPortfolio().catch(console.error);