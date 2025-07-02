#!/usr/bin/env tsx
/**
 * Verify deployment is accessible and ready
 * Used in CI/CD to ensure deployment succeeded
 */

import { verifyDeployment } from '../apps/web/app/api/link-check/link-check.integration.test';

async function main() {
  const deploymentUrl = process.env.PREVIEW_URL || process.env.DEPLOYMENT_URL;
  
  if (!deploymentUrl) {
    console.error('❌ No deployment URL provided');
    console.error('Set PREVIEW_URL or DEPLOYMENT_URL environment variable');
    process.exit(1);
  }

  console.log(`🔍 Verifying deployment: ${deploymentUrl}`);
  
  const startTime = Date.now();
  const result = await verifyDeployment(deploymentUrl);
  const duration = Date.now() - startTime;

  console.log(`\n📊 Verification Results (${duration}ms):`);
  console.log('─'.repeat(50));
  
  Object.entries(result.checks).forEach(([check, passed]) => {
    const icon = passed ? '✅' : '❌';
    console.log(`${icon} ${check}: ${passed ? 'PASSED' : 'FAILED'}`);
  });

  if (result.errors.length > 0) {
    console.log('\n❌ Errors:');
    result.errors.forEach(error => console.log(`  - ${error}`));
  }

  console.log('─'.repeat(50));
  console.log(`\n${result.success ? '✅' : '❌'} Overall: ${result.success ? 'SUCCESS' : 'FAILED'}`);

  // Exit with appropriate code
  process.exit(result.success ? 0 : 1);
}

// Run the verification
main().catch(error => {
  console.error('❌ Verification script failed:', error);
  process.exit(1);
});