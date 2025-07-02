import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { POST, GET } from './route';
import { NextRequest } from 'next/server';

// Mock tracing
vi.mock('@/lib/tracing', () => ({
  trace: vi.fn((params, callback) => callback({ 
    update: vi.fn(),
    metadata: {}
  })),
  flushAsync: vi.fn().mockResolvedValue(undefined)
}));

// Mock fetch for GitHub API
global.fetch = vi.fn();

describe('/api/rollback', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...originalEnv };
    process.env.GITHUB_TOKEN = 'test-github-token';
    process.env.GITHUB_REPOSITORY = 'test-owner/test-repo';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('POST', () => {
    const createRequest = (body: any, headers: Record<string, string> = {}) => {
      return new NextRequest('http://localhost:3000/api/rollback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AgentOps-Webhook': 'true',
          ...headers
        },
        body: JSON.stringify(body)
      });
    };

    it('should reject requests without AgentOps header', async () => {
      const request = new NextRequest('http://localhost:3000/api/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'alert.triggered' })
      });

      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.error).toBe('Unauthorized');
    });

    it('should handle test webhooks', async () => {
      const testPayload = {
        event: 'alert.triggered',
        alert: {
          id: 'test-alert-id',
          name: 'High P95 Latency Alert',
          metric: 'request_latency_p95',
          value: 25.3,
          threshold: 20,
          timestamp: '2024-01-01T12:00:00Z'
        },
        test: true
      };

      const request = createRequest(testPayload);
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('success');
      expect(data.mode).toBe('test');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('should ignore non-latency alerts', async () => {
      const payload = {
        event: 'alert.triggered',
        alert: {
          id: 'alert-123',
          metric: 'error_rate',
          value: 0.05,
          threshold: 0.01
        }
      };

      const request = createRequest(payload);
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('ignored');
      expect(data.message).toBe('Not a latency alert');
    });

    it('should ignore alerts below threshold', async () => {
      const payload = {
        event: 'alert.triggered',
        alert: {
          id: 'alert-123',
          metric: 'request_latency_p95',
          value: 15,
          threshold: 20
        }
      };

      const request = createRequest(payload);
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('ignored');
      expect(data.message).toBe('Latency below threshold');
    });

    it('should trigger GitHub workflow for high latency', async () => {
      const mockFetch = vi.mocked(fetch);
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 204,
        text: async () => ''
      } as Response);

      const payload = {
        event: 'alert.triggered',
        alert: {
          id: 'alert-123',
          name: 'High P95 Latency Alert',
          metric: 'request_latency_p95',
          value: 25.3,
          threshold: 20,
          timestamp: '2024-01-01T12:00:00Z'
        }
      };

      const request = createRequest(payload);
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('success');
      expect(data.message).toBe('Rollback workflow triggered');
      expect(data.alert).toEqual(payload.alert);

      // Verify GitHub API was called correctly
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.github.com/repos/test-owner/test-repo/actions/workflows/router-downgrade.yml/dispatches',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Authorization': 'Bearer test-github-token',
            'Accept': 'application/vnd.github.v3+json'
          }),
          body: expect.stringContaining('"ref":"main"')
        })
      );

      // Verify workflow inputs
      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.inputs).toEqual({
        alert_id: 'alert-123',
        metric_value: '25.3',
        threshold: '20',
        timestamp: '2024-01-01T12:00:00Z',
        reason: 'P95 latency 25.3s exceeded threshold 20s'
      });
    });

    it('should handle GitHub API errors', async () => {
      const mockFetch = vi.mocked(fetch);
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'Bad credentials'
      } as Response);

      const payload = {
        event: 'alert.triggered',
        alert: {
          id: 'alert-123',
          metric: 'request_latency_p95',
          value: 25.3,
          threshold: 20,
          timestamp: '2024-01-01T12:00:00Z'
        }
      };

      const request = createRequest(payload);
      const response = await POST(request);
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.error).toBe('Failed to trigger workflow');
    });

    it('should verify webhook signature when secret is configured', async () => {
      process.env.AGENTOPS_WEBHOOK_SECRET = 'test-secret';
      
      const payload = {
        event: 'alert.triggered',
        alert: { metric: 'request_latency_p95', value: 25, threshold: 20 }
      };

      // Request without signature
      const request1 = createRequest(payload);
      const response1 = await POST(request1);
      expect(response1.status).toBe(401);

      // Request with invalid signature
      const request2 = createRequest(payload, {
        'X-AgentOps-Signature': 'invalid-signature'
      });
      const response2 = await POST(request2);
      expect(response2.status).toBe(401);
    });
  });

  describe('GET', () => {
    it('should return health check status', async () => {
      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.status).toBe('healthy');
      expect(data.endpoint).toBe('/api/rollback');
      expect(data.configured).toEqual({
        github: true,
        webhookSecret: false
      });
    });
  });
});