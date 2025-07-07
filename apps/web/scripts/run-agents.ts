// Script to run agents for a portfolio
import { runStrategistAnalysis, runCopywriterForAllSections, runDesigner } from '@apex-portfolio/agents';

const jobId = process.argv[2] || '639bd436-c961-47de-8a82-b48344dfa231';

async function runAgentsPipeline() {
  try {
    console.log('Starting agent pipeline for job:', jobId);
    
    // Run strategist
    console.log('Running strategist...');
    await runStrategistAnalysis(jobId);
    console.log('Strategist completed!');
    
    // Run copywriter
    console.log('Running copywriter...');
    await runCopywriterForAllSections(jobId);
    console.log('Copywriter completed!');
    
    // Run designer
    console.log('Running designer...');
    await runDesigner(jobId);
    console.log('Designer completed!');
    
    console.log('All agents completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error running agents:', error);
    process.exit(1);
  }
}

runAgentsPipeline();