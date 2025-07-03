# CrewAI Auto-Improvement QA Pipeline

## Overview

The Auto-Improvement QA Pipeline is an automated system that detects and fixes visual UI regressions using CrewAI agents and Playwright visual testing. It runs automatically on preview deployments and creates pull requests with fixes when regressions are detected.

## Architecture

### Components

1. **Visual Regression Detection** (`apps/web/scripts/autoImprove.ts`)
   - Captures screenshots of key pages using Playwright
   - Compares against baseline images
   - Triggers fixes when diff exceeds 0.2% threshold

2. **GitHub Actions Workflow** (`.github/workflows/auto-improve.yml`)
   - Triggered on successful preview deployments
   - Runs the auto-improve script
   - Creates PRs with fixes automatically

3. **CrewAI Integration**
   - Analyzes visual diffs
   - Generates Tailwind CSS fixes
   - Focuses on minimal, targeted changes

## Configuration

### Environment Variables

- `PREVIEW_URL`: Automatically set by GitHub deployment status
- `OPENROUTER_API_KEY`: Required for CrewAI agent calls
- `GITHUB_TOKEN`: Provided by GitHub Actions for PR creation

### Pages Monitored

- Home page (`/`)
- Wizard page (`/wizard`)
- Wizard results page (`/wizard/results`)

### Thresholds

- **Visual Diff Threshold**: 0.2% (configurable in `autoImprove.ts`)
- **Viewport**: 1280x720 (desktop view)

## Workflow

1. **Deployment Trigger**
   ```yaml
   on:
     deployment_status:
       types: [created]
   ```

2. **Screenshot Capture**
   - Playwright launches Chromium
   - Navigates to each monitored page
   - Captures full-page screenshots
   - Waits for animations to complete

3. **Baseline Comparison**
   - First run creates baselines
   - Subsequent runs compare against baselines
   - Calculates pixel difference percentage

4. **Fix Generation**
   - If regression detected (>0.2% diff)
   - CrewAI analyzes the differences
   - Generates Tailwind CSS fixes
   - Focuses on spacing, colors, layout

5. **Pull Request Creation**
   - Auto-creates branch `auto-improve/{run-id}`
   - Commits fixes with descriptive message
   - Opens PR with details and preview link
   - Labels: `auto-improve`, `ui`

## Running Locally

```bash
# Install dependencies
pnpm install

# Install Playwright browsers
pnpm --filter @apex-portfolio/web exec playwright install chromium

# Run auto-improve (requires PREVIEW_URL)
cd apps/web
PREVIEW_URL=http://localhost:3000 pnpm tsx scripts/autoImprove.ts
```

## Baseline Management

Baselines are stored in `apps/web/visual-baseline/`:
- `home.png`
- `wizard.png`
- `wizard-results.png`

To reset baselines:
```bash
rm -rf apps/web/visual-baseline/
```

## Troubleshooting

### Common Issues

1. **No visual regressions detected**
   - Check if baselines exist
   - Verify threshold settings
   - Ensure pages load correctly

2. **CrewAI fixes not applied**
   - Verify OPENROUTER_API_KEY is set
   - Check API response in logs
   - Ensure file paths are correct

3. **PR creation fails**
   - Verify GITHUB_TOKEN permissions
   - Check branch protection rules
   - Ensure workflow has write access

### Debug Mode

Enable debug logging:
```typescript
// In autoImprove.ts
console.log(`Diff percentage: ${diffPercentage}`);
console.log(`CrewAI response:`, suggestions);
```

## Best Practices

1. **Review Auto-PRs**: Always review auto-generated PRs before merging
2. **Update Baselines**: After major UI changes, update baselines manually
3. **Monitor Costs**: CrewAI calls use OpenRouter credits
4. **Test Coverage**: Add new pages to monitoring as needed

## Future Improvements

- [ ] Mobile viewport testing
- [ ] Dark mode regression detection
- [ ] Performance metric tracking
- [ ] A/B test visual validation
- [ ] Cross-browser testing