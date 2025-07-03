import { NextRequest, NextResponse } from 'next/server';
import { withQuota } from '../withQuota';
import { createServerClient } from '@supabase/ssr';
import Stripe from 'stripe';

// Mock dependencies
jest.mock('@supabase/ssr');
jest.mock('next/headers', () => ({
  cookies: jest.fn(() => ({
    get: jest.fn((name) => ({ value: `mock-${name}` })),
  })),
}));
jest.mock('stripe');

const mockSupabase = {
  auth: {
    getUser: jest.fn(),
  },
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        eq: jest.fn(() => ({
          single: jest.fn(),
        })),
      })),
    })),
  })),
  rpc: jest.fn(),
};

const mockStripe = {
  customers: {
    list: jest.fn(),
  },
};

describe('withQuota middleware', () => {
  let mockRequest: NextRequest;
  let mockHandler: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mock request
    mockRequest = {
      clone: jest.fn(() => ({
        headers: new Map([]),
      })),
    } as unknown as NextRequest;

    // Setup mock handler
    mockHandler = jest.fn(() => Promise.resolve(NextResponse.json({ success: true })));

    // Setup Supabase mock
    (createServerClient as jest.Mock).mockReturnValue(mockSupabase);

    // Setup Stripe mock
    (Stripe as unknown as jest.Mock).mockReturnValue(mockStripe);
  });

  it('should return 401 if user is not authenticated', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    const middleware = withQuota({ limit: 1 });
    const response = await middleware(mockRequest, mockHandler);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
    expect(mockHandler).not.toHaveBeenCalled();
  });

  it('should allow request when usage is below limit', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'test@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: { count: 0 },
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockResolvedValue({
      data: [],
    });

    const middleware = withQuota({ limit: 1 });
    const response = await middleware(mockRequest, mockHandler);

    expect(mockHandler).toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it('should return 402 when free tier user exceeds quota', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'test@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: { count: 1 },
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockResolvedValue({
      data: [],
    });

    const middleware = withQuota({ limit: 1 });
    const response = await middleware(mockRequest, mockHandler);
    const data = await response.json();

    expect(response.status).toBe(402);
    expect(data.error).toBe('Quota exceeded');
    expect(data.message).toContain('You have reached your monthly limit of 1 deployment');
    expect(data.usage).toBe(1);
    expect(data.limit).toBe(1);
    expect(data.upgradeUrl).toBe('/pricing');
    expect(mockHandler).not.toHaveBeenCalled();
  });

  it('should allow unlimited usage for pro tier users', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'pro@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: { count: 100 }, // High usage
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockResolvedValue({
      data: [{
        id: 'cus_123',
        metadata: { tier: 'pro' },
      }],
    });

    const middleware = withQuota({ limit: 1 });
    const response = await middleware(mockRequest, mockHandler);

    expect(mockHandler).toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it('should handle no existing usage record', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'new@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST116', message: 'No rows found' },
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockResolvedValue({
      data: [],
    });

    const middleware = withQuota({ limit: 1 });
    const response = await middleware(mockRequest, mockHandler);

    expect(mockHandler).toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it('should handle Stripe API errors gracefully', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'test@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: { count: 0 },
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockRejectedValue(new Error('Stripe API error'));

    const middleware = withQuota({ limit: 1 });
    const response = await middleware(mockRequest, mockHandler);

    // Should continue with default limit
    expect(mockHandler).toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it('should use custom tier field from config', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'custom@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: { count: 50 },
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockResolvedValue({
      data: [{
        id: 'cus_123',
        metadata: { subscription_level: 'unlimited' },
      }],
    });

    const middleware = withQuota({ limit: 1, tierField: 'subscription_level' });
    const response = await middleware(mockRequest, mockHandler);

    expect(mockHandler).toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it('should add usage headers to request', async () => {
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-123', email: 'test@example.com' } },
      error: null,
    });

    const mockUsageQuery = {
      single: jest.fn().mockResolvedValue({
        data: { count: 0 },
        error: null,
      }),
    };

    mockSupabase.from.mockReturnValue({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          eq: jest.fn(() => mockUsageQuery),
        })),
      })),
    });

    mockStripe.customers.list.mockResolvedValue({
      data: [],
    });

    let capturedRequest: any;
    const mockClonedRequest = {
      headers: {
        set: jest.fn(),
      },
    };

    mockRequest.clone = jest.fn(() => mockClonedRequest as any);
    mockHandler.mockImplementation((req) => {
      capturedRequest = req;
      return Promise.resolve(NextResponse.json({ success: true }));
    });

    const middleware = withQuota({ limit: 1 });
    await middleware(mockRequest, mockHandler);

    expect(mockClonedRequest.headers.set).toHaveBeenCalledWith('X-User-Id', 'user-123');
    expect(mockClonedRequest.headers.set).toHaveBeenCalledWith('X-Current-Usage', '0');
    expect(mockClonedRequest.headers.set).toHaveBeenCalledWith('X-Usage-Limit', '1');
  });
});