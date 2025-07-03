# Apex Portfolio - Comprehensive Project Documentation

## Table of Contents
1. [Project Overview](#project-overview)
2. [Architecture & Tech Stack](#architecture--tech-stack)
3. [Sprint Implementation Details](#sprint-implementation-details)
4. [Core Features & Functionality](#core-features--functionality)
5. [Technical Implementation Details](#technical-implementation-details)
6. [Infrastructure & DevOps](#infrastructure--devops)
7. [Security & Performance](#security--performance)
8. [Testing & Quality Assurance](#testing--quality-assurance)
9. [Business Logic & Workflows](#business-logic--workflows)
10. [API Documentation](#api-documentation)
11. [Database Schema](#database-schema)
12. [Environment Configuration](#environment-configuration)

## Project Overview

Apex Portfolio is a sophisticated AI-powered portfolio generation platform that creates personalized, professional portfolios for users through an intelligent wizard interface. The system leverages multiple AI agents working in concert to generate optimized content, designs, and assets.

### Key Business Goals
- Automate portfolio creation for professionals
- Provide multi-language support for global reach
- Offer both free and premium templates
- Enable real-time customization and preview
- Track performance and analytics

### Target Users
- Freelancers and consultants
- Job seekers
- Creative professionals
- Small business owners

## Architecture & Tech Stack

### Frontend Architecture
- **Framework**: Next.js 14.2.30 with App Router
- **Language**: TypeScript with strict mode
- **Styling**: Tailwind CSS with custom design system
- **UI Components**: Custom component library (@apex-portfolio/ui)
- **State Management**: React Context + Hooks
- **Internationalization**: next-intl with dynamic locale routing
- **Forms**: React Hook Form with Zod validation

### Backend Architecture
- **API Routes**: Next.js Route Handlers
- **Database**: Supabase (PostgreSQL)
- **Authentication**: Supabase Auth
- **File Storage**: Supabase Storage
- **Payment Processing**: Stripe
- **Background Jobs**: Vercel Cron Jobs

### AI & LLM Integration
- **Primary Router**: OpenRouter API
- **Fallback**: RunPod serverless endpoints
- **Models Used**:
  - GPT-4 for strategy and copywriting
  - Claude 3 for content generation
  - DALL-E 3 for image generation
  - Custom fine-tuned models for specific tasks

### Monitoring & Analytics
- **Error Tracking**: Sentry
- **APM**: Datadog
- **Analytics**: Google Analytics 4
- **LLM Observability**: Langfuse
- **Custom Metrics**: Internal tracking system

### Infrastructure
- **Hosting**: Vercel (Edge Functions)
- **CDN**: Vercel Edge Network
- **DNS**: Vercel DNS
- **SSL**: Automatic HTTPS

## Sprint Implementation Details

### Sprint 1: Core AI Agent System
**Implemented Features:**
1. **Multi-Agent Architecture**
   - Strategist Agent: Analyzes user input and creates portfolio strategy
   - Copywriter Agent: Generates compelling copy based on strategy
   - Designer Agent: Creates visual design recommendations
   - Image Generator Agent: Produces custom images and graphics

2. **Agent Communication Protocol**
   - Structured message passing between agents
   - State management for agent workflows
   - Error handling and retry mechanisms

3. **LangGraph Integration**
   - Graph-based workflow orchestration
   - Conditional routing based on content
   - Parallel processing capabilities

### Sprint 2: Robust Router & Error Handling
**Implemented Features:**
1. **Smart Router System**
   - Primary/fallback provider logic
   - Cost optimization algorithms
   - Request queuing and rate limiting
   - Automatic retry with exponential backoff

2. **Budget Management**
   - Per-request cost tracking
   - Monthly budget limits
   - Cost alerts and notifications
   - Historical cost analytics

3. **Error Recovery**
   - Graceful degradation
   - Partial failure handling
   - User-friendly error messages
   - Automatic incident reporting

### Sprint 3: Memory System & Caching
**Implemented Features:**
1. **Distributed Memory System**
   - Redis-like in-memory caching
   - LRU eviction policy
   - TTL support
   - Serialization/deserialization

2. **Conversation Memory**
   - Context preservation across sessions
   - Token-efficient summarization
   - Relevance scoring
   - Memory pruning strategies

3. **Performance Optimizations**
   - Response caching
   - Preemptive cache warming
   - CDN integration
   - Edge caching strategies

### Sprint 4: Personalization & A/B Testing
**Implemented Features:**
1. **Personalization Engine**
   - User preference learning
   - Behavioral tracking
   - Dynamic content adaptation
   - Recommendation system

2. **A/B Testing Framework**
   - Feature flag system
   - Statistical significance testing
   - Conversion tracking
   - Automated winner selection

3. **Template System**
   - 30+ professional templates
   - Dynamic template selection
   - Custom template builder
   - Template performance tracking

### Sprint 5: Internationalization & Monitoring
**Implemented Features:**
1. **Multi-Language Support**
   - Dynamic locale detection
   - RTL language support
   - Translation management system
   - Locale-specific formatting

2. **Comprehensive Monitoring**
   - Real-time error tracking
   - Performance metrics
   - User behavior analytics
   - System health dashboards

3. **Infrastructure Improvements**
   - Auto-scaling configuration
   - Geographic distribution
   - Failover mechanisms
   - Backup strategies

## Core Features & Functionality

### 1. Portfolio Wizard
**Implementation Details:**
- Multi-step form with progress tracking
- Real-time validation and feedback
- Auto-save functionality
- Conditional logic for dynamic questions

**Technical Components:**
```typescript
// Wizard state management
interface WizardState {
  currentStep: number;
  responses: WizardResponses;
  validationErrors: ValidationError[];
  isProcessing: boolean;
}

// Step configuration
const wizardSteps: WizardStep[] = [
  { id: 'personal', title: 'Personal Information', component: PersonalInfoStep },
  { id: 'experience', title: 'Experience', component: ExperienceStep },
  { id: 'skills', title: 'Skills & Expertise', component: SkillsStep },
  { id: 'preferences', title: 'Design Preferences', component: PreferencesStep }
];
```

### 2. AI Content Generation Pipeline
**Processing Flow:**
1. User input validation and sanitization
2. Strategy generation (10-15 seconds)
3. Parallel content generation:
   - Copywriting (20-30 seconds)
   - Design generation (15-20 seconds)
   - Image generation (30-45 seconds)
4. Content assembly and optimization
5. Final review and adjustments

**Quality Controls:**
- Tone consistency checking
- Grammar and spell checking
- SEO optimization
- Readability scoring

### 3. Template Engine
**Features:**
- Component-based architecture
- Dynamic data binding
- Responsive design system
- Print-optimized layouts

**Template Structure:**
```typescript
interface Template {
  id: string;
  name: string;
  category: TemplateCategory;
  components: TemplateComponent[];
  styles: TemplateStyles;
  metadata: TemplateMetadata;
}
```

### 4. Payment Integration
**Stripe Implementation:**
- Checkout session creation
- Webhook handling for events
- Subscription management
- Usage-based billing for API calls

**Payment Flow:**
1. User selects premium template
2. Create Stripe checkout session
3. Redirect to Stripe hosted checkout
4. Handle webhook for payment confirmation
5. Unlock premium features
6. Send confirmation email

### 5. Analytics Dashboard
**Metrics Tracked:**
- Portfolio views and interactions
- Conversion rates
- User engagement metrics
- Performance indicators
- Revenue analytics

**Implementation:**
```typescript
// Analytics event tracking
trackEvent({
  category: 'Portfolio',
  action: 'View',
  label: portfolioId,
  value: timeSpent
});
```

## Technical Implementation Details

### 1. Database Schema

**Core Tables:**
```sql
-- Users table (managed by Supabase Auth)
auth.users

-- Profiles table
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  full_name TEXT,
  avatar_url TEXT,
  is_premium BOOLEAN DEFAULT false,
  credits INTEGER DEFAULT 100,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Jobs table (portfolio generation jobs)
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  input JSONB,
  output JSONB,
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Portfolios table
CREATE TABLE portfolios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  job_id TEXT REFERENCES jobs(id),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  content JSONB NOT NULL,
  template_id TEXT NOT NULL,
  is_published BOOLEAN DEFAULT true,
  views INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Templates table
CREATE TABLE templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  is_premium BOOLEAN DEFAULT false,
  price_cents INTEGER,
  preview_url TEXT,
  components JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Analytics events table
CREATE TABLE analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id UUID REFERENCES portfolios(id),
  event_type TEXT NOT NULL,
  event_data JSONB,
  user_agent TEXT,
  ip_address INET,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 2. API Routes Structure

**Authentication Endpoints:**
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/session` - Get current session

**Portfolio Endpoints:**
- `POST /api/wizard` - Start portfolio generation
- `GET /api/wizard?job_id={id}` - Check job status
- `GET /api/portfolio/[id]` - Get portfolio data
- `PUT /api/portfolio/[id]` - Update portfolio
- `DELETE /api/portfolio/[id]` - Delete portfolio

**Payment Endpoints:**
- `POST /api/stripe/checkout` - Create checkout session
- `POST /api/stripe/webhook` - Handle Stripe webhooks
- `GET /api/billing/usage` - Get usage statistics

**Admin Endpoints:**
- `GET /api/metrics` - System metrics (admin only)
- `GET /api/analytics` - Analytics dashboard data
- `POST /api/monitoring` - Sentry tunnel endpoint

### 3. Security Implementation

**Authentication & Authorization:**
```typescript
// Middleware for protected routes
export async function withAuth(handler: NextApiHandler) {
  return async (req: NextRequest) => {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const { data: { user }, error } = await supabase.auth.getUser(token);
    
    if (error || !user) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }
    
    // Add user to request
    (req as any).user = user;
    return handler(req);
  };
}
```

**Rate Limiting:**
```typescript
// Rate limiting implementation
const rateLimiter = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(req: NextRequest): boolean {
  const ip = req.headers.get('x-forwarded-for') || 'unknown';
  const now = Date.now();
  const limit = 100; // requests per hour
  const window = 60 * 60 * 1000; // 1 hour
  
  const record = rateLimiter.get(ip);
  
  if (!record || record.resetAt < now) {
    rateLimiter.set(ip, { count: 1, resetAt: now + window });
    return true;
  }
  
  if (record.count >= limit) {
    return false;
  }
  
  record.count++;
  return true;
}
```

### 4. Performance Optimizations

**Image Optimization:**
- Automatic format conversion (WebP/AVIF)
- Responsive image generation
- Lazy loading implementation
- CDN caching with long TTL

**Code Splitting:**
- Route-based splitting
- Component lazy loading
- Dynamic imports for heavy libraries
- Prefetching critical routes

**Database Optimizations:**
- Indexed columns for common queries
- Materialized views for analytics
- Connection pooling
- Query result caching

### 5. Error Handling

**Global Error Boundary:**
```typescript
export class ErrorBoundary extends React.Component<Props, State> {
  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    
    // Log to Sentry
    Sentry.captureException(error, {
      contexts: {
        react: {
          componentStack: errorInfo.componentStack
        }
      }
    });
  }
  
  render() {
    if (this.state.hasError) {
      return <ErrorFallback />;
    }
    
    return this.props.children;
  }
}
```

**API Error Handling:**
```typescript
export function handleApiError(error: unknown): NextResponse {
  console.error('API Error:', error);
  
  if (error instanceof ZodError) {
    return NextResponse.json({
      error: 'Validation failed',
      details: error.errors
    }, { status: 400 });
  }
  
  if (error instanceof AuthError) {
    return NextResponse.json({
      error: error.message
    }, { status: 401 });
  }
  
  // Log unexpected errors
  Sentry.captureException(error);
  
  return NextResponse.json({
    error: 'Internal server error'
  }, { status: 500 });
}
```

## Infrastructure & DevOps

### 1. CI/CD Pipeline

**GitHub Actions Workflow:**
```yaml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v3
      - run: pnpm install
      - run: pnpm test
      - run: pnpm lint
      - run: pnpm type-check

  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v3
      - run: pnpm install
      - run: pnpm build
      - uses: actions/upload-artifact@v3

  deploy:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: vercel/action@v3
```

### 2. Environment Configuration

**Development Environment:**
```env
# .env.local
NEXT_PUBLIC_SUPABASE_URL=https://[project].supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=[anon-key]
SUPABASE_SERVICE_ROLE_KEY=[service-key]

OPENROUTER_API_KEY=[api-key]
RUNPOD_API_KEY=[api-key]
RUNPOD_ENDPOINT_ID=[endpoint-id]

STRIPE_SECRET_KEY=[secret-key]
STRIPE_WEBHOOK_SECRET=[webhook-secret]

SENTRY_DSN=[dsn]
SENTRY_AUTH_TOKEN=[token]

LANGFUSE_PUBLIC_KEY=[public-key]
LANGFUSE_SECRET_KEY=[secret-key]
```

### 3. Monitoring Setup

**Sentry Configuration:**
- Error tracking with source maps
- Performance monitoring
- Release tracking
- Custom breadcrumbs

**Datadog Integration:**
- APM with distributed tracing
- Custom metrics
- Log aggregation
- Synthetic monitoring

**Alerting Rules:**
- Error rate > 5% - PagerDuty alert
- Response time > 3s - Slack notification
- Budget usage > 80% - Email alert
- Failed payments - Immediate notification

### 4. Backup & Recovery

**Database Backups:**
- Daily automated backups
- 30-day retention
- Point-in-time recovery
- Cross-region replication

**Code Backups:**
- Git repository mirroring
- Tagged releases
- Artifact storage
- Configuration backups

## Testing & Quality Assurance

### 1. Unit Tests

**Test Coverage:**
- Components: 85%
- API Routes: 90%
- Utility Functions: 95%
- AI Agents: 80%

**Example Test:**
```typescript
describe('PortfolioGenerator', () => {
  it('should generate portfolio with valid input', async () => {
    const input = createMockWizardInput();
    const generator = new PortfolioGenerator();
    
    const result = await generator.generate(input);
    
    expect(result).toHaveProperty('strategy');
    expect(result).toHaveProperty('content');
    expect(result).toHaveProperty('design');
    expect(result.content.sections).toHaveLength(5);
  });
});
```

### 2. Integration Tests

**API Testing:**
```typescript
describe('POST /api/wizard', () => {
  it('should create job and return job ID', async () => {
    const response = await request(app)
      .post('/api/wizard')
      .send(validWizardInput)
      .expect(200);
    
    expect(response.body).toHaveProperty('jobId');
    expect(response.body.jobId).toMatch(/^job_/);
  });
});
```

### 3. E2E Tests

**Playwright Tests:**
```typescript
test('complete portfolio creation flow', async ({ page }) => {
  await page.goto('/wizard');
  
  // Fill personal information
  await page.fill('[name="name"]', 'John Doe');
  await page.fill('[name="email"]', 'john@example.com');
  await page.click('text=Next');
  
  // Complete all steps...
  
  // Verify portfolio creation
  await expect(page).toHaveURL(/\/portfolio\/.+/);
  await expect(page.locator('h1')).toContainText('John Doe');
});
```

## Business Logic & Workflows

### 1. Portfolio Generation Workflow

```mermaid
graph TD
    A[User Input] --> B[Validation]
    B --> C{Valid?}
    C -->|No| D[Return Errors]
    C -->|Yes| E[Create Job]
    E --> F[Strategy Generation]
    F --> G[Parallel Processing]
    G --> H[Content Generation]
    G --> I[Design Generation]
    G --> J[Image Generation]
    H --> K[Assembly]
    I --> K
    J --> K
    K --> L[Quality Check]
    L --> M{Approved?}
    M -->|No| N[Regenerate]
    M -->|Yes| O[Save Portfolio]
    O --> P[Notify User]
```

### 2. Payment Processing Workflow

1. User selects premium template
2. System calculates pricing
3. Create Stripe checkout session
4. User completes payment
5. Stripe sends webhook
6. System verifies webhook signature
7. Update user premium status
8. Unlock premium features
9. Send confirmation email
10. Log transaction

### 3. Content Moderation Workflow

**Automated Checks:**
- Profanity filtering
- Spam detection
- Copyright violation scanning
- Personal information detection

**Manual Review Triggers:**
- High-risk content flags
- User reports
- Unusual patterns
- First-time users

## Current State & Next Steps

### Completed Features
✅ Multi-agent AI system with LangGraph
✅ Robust routing with fallback providers
✅ Memory system with caching
✅ Personalization engine
✅ A/B testing framework
✅ Internationalization (i18n)
✅ Comprehensive monitoring
✅ Payment integration
✅ Analytics dashboard
✅ 30+ professional templates

### Known Issues (Resolved)
✅ TypeScript compilation errors - Fixed
✅ Runtime initialization issues - Fixed
✅ Dynamic rendering problems - Fixed
✅ Build timeout issues - Fixed

### Recommended Next Steps
1. **Mobile App Development**
   - React Native implementation
   - API synchronization
   - Offline capabilities

2. **Advanced AI Features**
   - Voice input support
   - Real-time collaboration
   - AI-powered suggestions

3. **Enterprise Features**
   - Team management
   - White-label options
   - API access

4. **Performance Enhancements**
   - Edge computing optimization
   - WebAssembly integration
   - Progressive Web App

5. **Business Intelligence**
   - Advanced analytics
   - Predictive modeling
   - Revenue optimization

## Deployment Checklist

- [x] Environment variables configured
- [x] Database migrations run
- [x] Stripe webhooks configured
- [x] Sentry project created
- [x] Datadog agent installed
- [x] DNS records updated
- [x] SSL certificates active
- [x] CDN configured
- [x] Monitoring alerts set
- [x] Backup strategy implemented

This documentation represents the complete state of the Apex Portfolio project as of the latest commit (bd818e9).