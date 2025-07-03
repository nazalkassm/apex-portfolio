import { test, expect } from '@playwright/test';

test.describe('Open Graph Meta Tags', () => {
  const testJobId = 'test-job-123'; // This should be replaced with a real job ID in CI
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  test('should have all required OG meta tags', async ({ page }) => {
    // Navigate to portfolio page
    await page.goto(`${baseUrl}/portfolio/${testJobId}`);

    // Check for og:title
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
    expect(ogTitle).toBeTruthy();
    expect(ogTitle).toContain(' - '); // Should contain name and headline

    // Check for og:description
    const ogDescription = await page.locator('meta[property="og:description"]').getAttribute('content');
    expect(ogDescription).toBeTruthy();
    expect(ogDescription.length).toBeGreaterThan(50); // Should have meaningful description
    expect(ogDescription.length).toBeLessThanOrEqual(160); // Should be optimized for social

    // Check for og:image
    const ogImage = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImage).toBeTruthy();
    expect(ogImage).toContain('/og/');
    expect(ogImage).toMatch(/\.(jpg|jpeg|png)$/i);

    // Check for og:type
    const ogType = await page.locator('meta[property="og:type"]').getAttribute('content');
    expect(ogType).toBe('profile');

    // Check for og:url
    const ogUrl = await page.locator('meta[property="og:url"]').getAttribute('content');
    expect(ogUrl).toBeTruthy();
    expect(ogUrl).toContain(`/portfolio/${testJobId}`);

    // Check image dimensions
    const ogImageWidth = await page.locator('meta[property="og:image:width"]').getAttribute('content');
    const ogImageHeight = await page.locator('meta[property="og:image:height"]').getAttribute('content');
    expect(ogImageWidth).toBe('1200');
    expect(ogImageHeight).toBe('630');

    // Check for Twitter card meta tags
    const twitterCard = await page.locator('meta[name="twitter:card"]').getAttribute('content');
    expect(twitterCard).toBe('summary_large_image');

    const twitterTitle = await page.locator('meta[name="twitter:title"]').getAttribute('content');
    expect(twitterTitle).toBeTruthy();

    const twitterDescription = await page.locator('meta[name="twitter:description"]').getAttribute('content');
    expect(twitterDescription).toBeTruthy();

    const twitterImage = await page.locator('meta[name="twitter:image"]').getAttribute('content');
    expect(twitterImage).toBeTruthy();
  });

  test('should have valid OG image that loads', async ({ page }) => {
    await page.goto(`${baseUrl}/portfolio/${testJobId}`);

    // Get OG image URL
    const ogImageUrl = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(ogImageUrl).toBeTruthy();

    // Try to load the image
    const response = await page.request.get(ogImageUrl!);
    expect(response.status()).toBe(200);
    
    // Check content type
    const contentType = response.headers()['content-type'];
    expect(contentType).toMatch(/image\/(jpeg|jpg|png)/);

    // Check image size is reasonable (between 10KB and 5MB)
    const contentLength = response.headers()['content-length'];
    if (contentLength) {
      const sizeInBytes = parseInt(contentLength);
      expect(sizeInBytes).toBeGreaterThan(10 * 1024); // > 10KB
      expect(sizeInBytes).toBeLessThan(5 * 1024 * 1024); // < 5MB
    }
  });

  test('should pass Facebook Debugger requirements', async ({ page }) => {
    await page.goto(`${baseUrl}/portfolio/${testJobId}`);

    // Check for required meta tags
    const requiredMeta = [
      'meta[property="og:title"]',
      'meta[property="og:description"]',
      'meta[property="og:image"]',
      'meta[property="og:url"]',
      'meta[property="og:type"]',
    ];

    for (const selector of requiredMeta) {
      const element = await page.locator(selector);
      await expect(element).toHaveCount(1); // Should have exactly one of each
      const content = await element.getAttribute('content');
      expect(content).toBeTruthy();
    }

    // Check that title and description are not too long
    const title = await page.locator('meta[property="og:title"]').getAttribute('content');
    expect(title!.length).toBeLessThanOrEqual(60);

    const description = await page.locator('meta[property="og:description"]').getAttribute('content');
    expect(description!.length).toBeLessThanOrEqual(160);
  });

  test('should pass X (Twitter) Card Validator requirements', async ({ page }) => {
    await page.goto(`${baseUrl}/portfolio/${testJobId}`);

    // Check for required Twitter meta tags
    const requiredTwitterMeta = [
      'meta[name="twitter:card"]',
      'meta[name="twitter:title"]',
      'meta[name="twitter:description"]',
      'meta[name="twitter:image"]',
    ];

    for (const selector of requiredTwitterMeta) {
      const element = await page.locator(selector);
      await expect(element).toHaveCount(1);
      const content = await element.getAttribute('content');
      expect(content).toBeTruthy();
    }

    // Twitter specific validations
    const twitterTitle = await page.locator('meta[name="twitter:title"]').getAttribute('content');
    expect(twitterTitle!.length).toBeLessThanOrEqual(70); // Twitter recommends max 70 chars

    const twitterDescription = await page.locator('meta[name="twitter:description"]').getAttribute('content');
    expect(twitterDescription!.length).toBeLessThanOrEqual(200); // Twitter allows up to 200 chars
  });

  test('should have structured data for SEO', async ({ page }) => {
    await page.goto(`${baseUrl}/portfolio/${testJobId}`);

    // Check for JSON-LD structured data
    const structuredData = await page.locator('script[type="application/ld+json"]').textContent();
    
    if (structuredData) {
      const parsed = JSON.parse(structuredData);
      expect(parsed['@context']).toBe('https://schema.org');
      expect(parsed['@type']).toBe('Person');
      expect(parsed.name).toBeTruthy();
      expect(parsed.jobTitle).toBeTruthy();
    }
  });
});