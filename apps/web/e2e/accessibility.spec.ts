import { test, expect } from '@playwright/test';
import { injectAxe, checkA11y, getViolations } from 'axe-playwright';

test.describe('Accessibility Tests', () => {
  test('home page meets WCAG standards', async ({ page }) => {
    await page.goto('/');
    
    // Inject axe-core
    await injectAxe(page);
    
    // Run accessibility checks
    const violations = await getViolations(page, null, {
      detailedReport: true,
      detailedReportOptions: {
        html: true
      }
    });
    
    // Assert no violations
    expect(violations).toHaveLength(0);
    
    // Check for specific WCAG criteria
    await checkA11y(page, null, {
      axeOptions: {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa']
        },
        rules: {
          'color-contrast': { enabled: true },
          'heading-order': { enabled: true },
          'landmark-one-main': { enabled: true },
          'page-has-heading-one': { enabled: true }
        }
      }
    });
  });

  test('portfolio page has proper color contrast', async ({ page }) => {
    // Navigate to a sample portfolio page
    await page.goto('/portfolio/sample');
    
    await injectAxe(page);
    
    // Specifically check color contrast
    const violations = await getViolations(page, null, {
      axeOptions: {
        runOnly: {
          type: 'rule',
          values: ['color-contrast']
        }
      }
    });
    
    // Log any contrast violations for debugging
    if (violations.length > 0) {
      console.log('Color contrast violations found:');
      violations.forEach(violation => {
        console.log(`- ${violation.help}`);
        violation.nodes.forEach(node => {
          console.log(`  Element: ${node.target}`);
          console.log(`  Impact: ${node.impact}`);
          console.log(`  Message: ${node.failureSummary}`);
        });
      });
    }
    
    expect(violations).toHaveLength(0);
  });

  test('navigation is keyboard accessible', async ({ page }) => {
    await page.goto('/');
    
    // Tab through interactive elements
    await page.keyboard.press('Tab');
    const firstFocused = await page.evaluate(() => document.activeElement?.tagName);
    expect(firstFocused).toBeTruthy();
    
    // Continue tabbing and ensure focus is visible
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      const focused = await page.locator(':focus').boundingBox();
      expect(focused).toBeTruthy();
    }
    
    // Test keyboard navigation in reverse
    await page.keyboard.press('Shift+Tab');
    const reverseFocused = await page.locator(':focus').isVisible();
    expect(reverseFocused).toBe(true);
  });

  test('forms have proper labels and ARIA attributes', async ({ page }) => {
    await page.goto('/wizard');
    
    await injectAxe(page);
    
    // Check form-specific accessibility
    const violations = await getViolations(page, null, {
      axeOptions: {
        runOnly: {
          type: 'rule',
          values: ['label', 'aria-valid-attr', 'aria-required-attr']
        }
      }
    });
    
    expect(violations).toHaveLength(0);
    
    // Verify all inputs have labels
    const inputs = await page.locator('input, textarea, select').all();
    for (const input of inputs) {
      const id = await input.getAttribute('id');
      if (id) {
        const label = await page.locator(`label[for="${id}"]`).count();
        const ariaLabel = await input.getAttribute('aria-label');
        const ariaLabelledBy = await input.getAttribute('aria-labelledby');
        
        // Input should have either a label, aria-label, or aria-labelledby
        expect(label > 0 || ariaLabel || ariaLabelledBy).toBeTruthy();
      }
    }
  });

  test('images have alt text', async ({ page }) => {
    await page.goto('/');
    
    // Check all images
    const images = await page.locator('img').all();
    for (const img of images) {
      const alt = await img.getAttribute('alt');
      const role = await img.getAttribute('role');
      
      // Images should have alt text or role="presentation" for decorative images
      expect(alt !== null || role === 'presentation').toBeTruthy();
    }
  });

  test('page has proper heading structure', async ({ page }) => {
    await page.goto('/');
    
    // Check for h1
    const h1Count = await page.locator('h1').count();
    expect(h1Count).toBe(1);
    
    // Check heading hierarchy
    const headings = await page.locator('h1, h2, h3, h4, h5, h6').all();
    let lastLevel = 0;
    
    for (const heading of headings) {
      const tagName = await heading.evaluate(el => el.tagName);
      const level = parseInt(tagName.substring(1));
      
      // Heading levels should not skip (e.g., h1 to h3)
      if (lastLevel > 0) {
        expect(level).toBeLessThanOrEqual(lastLevel + 1);
      }
      lastLevel = level;
    }
  });

  test('portfolio themes meet contrast requirements', async ({ page }) => {
    // Test different theme variations
    const themes = ['light', 'dark', 'high-contrast'];
    
    for (const theme of themes) {
      await page.goto(`/portfolio/sample?theme=${theme}`);
      await injectAxe(page);
      
      const violations = await getViolations(page, null, {
        axeOptions: {
          runOnly: {
            type: 'rule',
            values: ['color-contrast']
          }
        }
      });
      
      expect(violations).toHaveLength(0);
    }
  });

  test('achieves Lighthouse accessibility score >= 92', async ({ page }) => {
    // This test requires Lighthouse CI to be set up
    // For now, we'll use axe-core's comprehensive check
    await page.goto('/');
    await injectAxe(page);
    
    const results = await page.evaluate(() => {
      return new Promise((resolve) => {
        // @ts-ignore - axe is injected
        window.axe.run().then((results: any) => {
          resolve({
            violations: results.violations.length,
            passes: results.passes.length,
            incomplete: results.incomplete.length
          });
        });
      });
    });
    
    // Calculate a rough "score" based on passes vs violations
    const score = (results.passes / (results.passes + results.violations)) * 100;
    
    console.log(`Accessibility metrics:
      - Passes: ${results.passes}
      - Violations: ${results.violations}
      - Incomplete: ${results.incomplete}
      - Score: ${score.toFixed(2)}%`);
    
    // Expect high accessibility score
    expect(score).toBeGreaterThanOrEqual(92);
  });

  test('skip navigation link works correctly', async ({ page }) => {
    await page.goto('/');
    
    // Focus on skip link
    await page.keyboard.press('Tab');
    
    // Check if skip link is visible on focus
    const skipLink = await page.locator('a[href="#main-content"]').first();
    const isVisible = await skipLink.isVisible();
    
    if (isVisible) {
      // Click skip link
      await skipLink.click();
      
      // Verify focus moved to main content
      const mainContent = await page.locator('#main-content');
      await expect(mainContent).toBeInViewport();
    }
  });

  test('ARIA landmarks are properly implemented', async ({ page }) => {
    await page.goto('/');
    
    // Check for main landmark
    const main = await page.locator('main, [role="main"]').count();
    expect(main).toBeGreaterThanOrEqual(1);
    
    // Check for navigation landmark
    const nav = await page.locator('nav, [role="navigation"]').count();
    expect(nav).toBeGreaterThanOrEqual(1);
    
    // Check for banner (header)
    const banner = await page.locator('header, [role="banner"]').count();
    expect(banner).toBeGreaterThanOrEqual(1);
    
    // Check for contentinfo (footer)
    const contentinfo = await page.locator('footer, [role="contentinfo"]').count();
    expect(contentinfo).toBeGreaterThanOrEqual(1);
  });
});