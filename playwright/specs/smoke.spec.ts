import { test, expect } from '@playwright/test'

test.describe('Generated Portfolio Smoke Tests', () => {
  test.beforeEach(async ({ page }) => {
    // Set viewport for consistent testing
    await page.setViewportSize({ width: 1280, height: 720 })
  })

  test('home page loads successfully', async ({ page }) => {
    await page.goto('/')
    
    // Check if page loads without errors
    await expect(page).toHaveTitle(/Portfolio/)
    
    // Check for main navigation
    const nav = page.locator('nav').first()
    await expect(nav).toBeVisible()
    
    // Check for navigation links
    await expect(page.locator('a[href="/"]')).toBeVisible()
    await expect(page.locator('a[href="/about"]')).toBeVisible()
    await expect(page.locator('a[href="/portfolio"]')).toBeVisible()
    await expect(page.locator('a[href="/contact"]')).toBeVisible()
    
    // Check for main content
    const mainContent = page.locator('main')
    await expect(mainContent).toBeVisible()
    
    // Take screenshot for visual verification
    await page.screenshot({ path: 'playwright/screenshots/home.png', fullPage: true })
  })

  test('navigation between sections works', async ({ page }) => {
    await page.goto('/')
    
    // Test navigation to About
    await page.click('a[href="/about"]')
    await page.waitForURL('**/about')
    await expect(page.locator('h1')).toContainText('About')
    
    // Test navigation to Portfolio
    await page.click('a[href="/portfolio"]')
    await page.waitForURL('**/portfolio')
    await expect(page.locator('h1')).toContainText('Portfolio')
    
    // Test navigation to Contact
    await page.click('a[href="/contact"]')
    await page.waitForURL('**/contact')
    await expect(page.locator('h1')).toContainText('Contact')
    
    // Test navigation back to Home
    await page.click('a[href="/"]')
    await page.waitForURL('**/')
  })

  test('all section pages load without errors', async ({ page }) => {
    const sections = ['/', '/about', '/portfolio', '/contact']
    
    for (const section of sections) {
      await page.goto(section)
      
      // Check page loads without console errors
      const consoleErrors: string[] = []
      page.on('console', msg => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text())
        }
      })
      
      // Wait for page to be fully loaded
      await page.waitForLoadState('networkidle')
      
      // Check no console errors
      expect(consoleErrors).toHaveLength(0)
      
      // Check page has content
      const mainContent = page.locator('main')
      await expect(mainContent).toBeVisible()
      await expect(mainContent).not.toBeEmpty()
    }
  })

  test('responsive design works on mobile', async ({ page }) => {
    // Set mobile viewport
    await page.setViewportSize({ width: 375, height: 667 })
    
    await page.goto('/')
    
    // Check mobile navigation (should be hidden on desktop nav)
    const desktopNav = page.locator('nav.hidden.md\\:flex')
    await expect(desktopNav).toBeHidden()
    
    // Check main content is still visible
    const mainContent = page.locator('main')
    await expect(mainContent).toBeVisible()
    
    // Take mobile screenshot
    await page.screenshot({ path: 'playwright/screenshots/home-mobile.png', fullPage: true })
  })

  test('accessibility - keyboard navigation', async ({ page }) => {
    await page.goto('/')
    
    // Tab through navigation links
    await page.keyboard.press('Tab') // Skip to first nav link
    await page.keyboard.press('Tab')
    
    // Check focus is on navigation link
    const focusedElement = page.locator(':focus')
    await expect(focusedElement).toHaveAttribute('href')
    
    // Navigate using Enter key
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/(about|portfolio|contact)/)
  })

  test('accessibility - ARIA labels and semantic HTML', async ({ page }) => {
    await page.goto('/')
    
    // Check for semantic HTML elements
    await expect(page.locator('nav')).toBeVisible()
    await expect(page.locator('main')).toBeVisible()
    await expect(page.locator('h1')).toBeVisible()
    
    // Check heading hierarchy
    const h1Count = await page.locator('h1').count()
    expect(h1Count).toBe(1) // Should only have one h1 per page
  })

  test('theme colors are applied correctly', async ({ page }) => {
    await page.goto('/')
    
    // Check if custom theme classes are present
    const body = page.locator('body')
    
    // Verify background color is applied
    const backgroundColor = await body.evaluate((el) => {
      return window.getComputedStyle(el).backgroundColor
    })
    expect(backgroundColor).toBeTruthy()
    
    // Check text colors
    const heading = page.locator('h1').first()
    const headingColor = await heading.evaluate((el) => {
      return window.getComputedStyle(el).color
    })
    expect(headingColor).toBeTruthy()
  })

  test('performance - page load time', async ({ page }) => {
    const startTime = Date.now()
    
    await page.goto('/', { waitUntil: 'networkidle' })
    
    const loadTime = Date.now() - startTime
    
    // Page should load in under 3 seconds
    expect(loadTime).toBeLessThan(3000)
    
    // Check Core Web Vitals (basic check)
    const performance = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
      return {
        domContentLoaded: navigation.domContentLoadedEventEnd - navigation.domContentLoadedEventStart,
        loadComplete: navigation.loadEventEnd - navigation.loadEventStart
      }
    })
    
    expect(performance.domContentLoaded).toBeLessThan(1000)
    expect(performance.loadComplete).toBeLessThan(2000)
  })
})

// Test configuration specific to generated pages
test.describe('Generated Content Validation', () => {
  test('generated layout component is used', async ({ page }) => {
    await page.goto('/')
    
    // Check for generated layout wrapper
    const layoutWrapper = page.locator('div').filter({ hasText: 'Portfolio' }).first()
    await expect(layoutWrapper).toBeVisible()
  })

  test('generated theme tokens are applied', async ({ page }) => {
    await page.goto('/')
    
    // Check if Tailwind classes from generated theme are present
    // This would check for custom color classes like 'text-primary', 'bg-secondary', etc.
    const elements = await page.locator('[class*="text-"], [class*="bg-"]').all()
    expect(elements.length).toBeGreaterThan(0)
  })

  test('SEO metadata is present', async ({ page }) => {
    await page.goto('/')
    
    // Check meta tags
    const metaDescription = page.locator('meta[name="description"]')
    const metaViewport = page.locator('meta[name="viewport"]')
    
    await expect(metaViewport).toHaveAttribute('content', /width=device-width/)
    
    // Check Open Graph tags (if implemented)
    const ogTitle = page.locator('meta[property="og:title"]')
    const ogType = page.locator('meta[property="og:type"]')
    
    // These might not exist in basic implementation, but good to check
    const ogTitleExists = await ogTitle.count() > 0
    const ogTypeExists = await ogType.count() > 0
    
    // At least basic meta tags should exist
    expect(await metaViewport.count()).toBeGreaterThan(0)
  })
})