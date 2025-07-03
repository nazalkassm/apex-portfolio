import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GoogleAnalyticsService } from '../ga';

// Mock the GA client
vi.mock('@google-analytics/data', () => ({
  BetaAnalyticsDataClient: vi.fn().mockImplementation(() => ({
    runReport: vi.fn(),
    runRealtimeReport: vi.fn(),
  })),
}));

describe('GoogleAnalyticsService', () => {
  let gaService: GoogleAnalyticsService;
  let mockClient: any;

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Reset environment variables
    process.env.GA_PROPERTY_ID = 'test-property-123';
    process.env.GA_SERVICE_ACCOUNT_KEY = JSON.stringify({
      type: 'service_account',
      project_id: 'test-project',
      private_key: 'test-key',
      client_email: 'test@test.iam.gserviceaccount.com',
    });

    gaService = new GoogleAnalyticsService();
    mockClient = (gaService as any).client;
  });

  describe('getMetrics', () => {
    it('should return mock data when GA client is not initialized', async () => {
      // Create service without credentials
      delete process.env.GA_SERVICE_ACCOUNT_KEY;
      const serviceWithoutCreds = new GoogleAnalyticsService();
      
      const metrics = await serviceWithoutCreds.getMetrics('7daysAgo', 'today');
      
      expect(metrics).toHaveProperty('pageViews');
      expect(metrics).toHaveProperty('uniqueVisitors');
      expect(metrics).toHaveProperty('avgSessionDuration');
      expect(metrics).toHaveProperty('bounceRate');
      expect(metrics).toHaveProperty('topPages');
      expect(metrics).toHaveProperty('deviceBreakdown');
      expect(metrics.topPages).toHaveLength(5);
    });

    it('should fetch real metrics when GA client is available', async () => {
      mockClient.runReport.mockResolvedValueOnce([{
        rows: [{
          metricValues: [
            { value: '5000' },    // pageViews
            { value: '1500' },    // uniqueVisitors
            { value: '125.5' },   // avgSessionDuration
            { value: '42.3' },    // bounceRate
          ],
        }],
      }]);

      mockClient.runReport.mockResolvedValueOnce([{
        rows: [
          { dimensionValues: [{ value: '/' }], metricValues: [{ value: '1500' }] },
          { dimensionValues: [{ value: '/about' }], metricValues: [{ value: '800' }] },
        ],
      }]);

      mockClient.runReport.mockResolvedValueOnce([{
        rows: [
          { dimensionValues: [{ value: 'desktop' }], metricValues: [{ value: '800' }] },
          { dimensionValues: [{ value: 'mobile' }], metricValues: [{ value: '600' }] },
          { dimensionValues: [{ value: 'tablet' }], metricValues: [{ value: '100' }] },
        ],
      }]);

      const metrics = await gaService.getMetrics('7daysAgo', 'today');

      expect(metrics.pageViews).toBe(5000);
      expect(metrics.uniqueVisitors).toBe(1500);
      expect(metrics.avgSessionDuration).toBe(125.5);
      expect(metrics.bounceRate).toBe(42.3);
      expect(metrics.topPages).toHaveLength(2);
      expect(metrics.topPages[0]).toEqual({ page: '/', views: 1500 });
      expect(metrics.deviceBreakdown).toEqual({
        desktop: 800,
        mobile: 600,
        tablet: 100,
      });
    });

    it('should handle GA API errors gracefully', async () => {
      mockClient.runReport.mockRejectedValue(new Error('GA API Error'));

      const metrics = await gaService.getMetrics('7daysAgo', 'today');

      // Should return mock data on error
      expect(metrics).toHaveProperty('pageViews');
      expect(metrics.pageViews).toBeGreaterThan(0);
    });
  });

  describe('getRealtimeUsers', () => {
    it('should return mock data when GA client is not initialized', async () => {
      delete process.env.GA_SERVICE_ACCOUNT_KEY;
      const serviceWithoutCreds = new GoogleAnalyticsService();
      
      const users = await serviceWithoutCreds.getRealtimeUsers();
      
      expect(users).toBeGreaterThanOrEqual(10);
      expect(users).toBeLessThanOrEqual(60);
    });

    it('should fetch realtime users when GA client is available', async () => {
      mockClient.runRealtimeReport.mockResolvedValue([{
        rows: [{
          metricValues: [{ value: '25' }],
        }],
      }]);

      const users = await gaService.getRealtimeUsers();

      expect(users).toBe(25);
      expect(mockClient.runRealtimeReport).toHaveBeenCalledWith({
        property: 'properties/test-property-123',
        metrics: [{ name: 'activeUsers' }],
      });
    });

    it('should handle realtime API errors gracefully', async () => {
      mockClient.runRealtimeReport.mockRejectedValue(new Error('Realtime API Error'));

      const users = await gaService.getRealtimeUsers();

      expect(users).toBe(0);
    });
  });

  describe('initialization', () => {
    it('should handle invalid service account key gracefully', () => {
      process.env.GA_SERVICE_ACCOUNT_KEY = 'invalid-json';
      
      const service = new GoogleAnalyticsService();
      
      expect((service as any).client).toBeNull();
    });

    it('should initialize without property ID', () => {
      delete process.env.GA_PROPERTY_ID;
      
      const service = new GoogleAnalyticsService();
      
      expect((service as any).propertyId).toBe('');
    });
  });
});