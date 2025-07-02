import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { withRelease } from './tracing';

describe('tracing', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('withRelease', () => {
    it('should add release tag when RELEASE_TAG is set', () => {
      process.env.RELEASE_TAG = 'sprint1';
      
      const span = { name: 'test-span' } as any;
      const result = withRelease(span);
      
      expect(result).toEqual({
        name: 'test-span',
        tags: ['release:sprint1'],
      });
    });

    it('should append to existing tags', () => {
      process.env.RELEASE_TAG = 'sprint1';
      
      const span = { name: 'test-span', tags: ['existing-tag'] };
      const result = withRelease(span);
      
      expect(result).toEqual({
        name: 'test-span',
        tags: ['existing-tag', 'release:sprint1'],
      });
    });

    it('should not duplicate release tags', () => {
      process.env.RELEASE_TAG = 'sprint1';
      
      const span = { name: 'test-span', tags: ['release:sprint1'] };
      const result = withRelease(span);
      
      expect(result).toEqual({
        name: 'test-span',
        tags: ['release:sprint1'],
      });
    });

    it('should return span unchanged when RELEASE_TAG is not set', () => {
      delete process.env.RELEASE_TAG;
      
      const span = { name: 'test-span' } as any;
      const result = withRelease(span);
      
      expect(result).toBe(span);
    });
  });

  describe('trace integration', () => {
    it('should add release tag to trace params', async () => {
      process.env.RELEASE_TAG = 'sprint1';
      
      // Mock langfuse module
      const mockTrace = vi.fn((params: any, callback?: any) => {
        if (callback) {
          return callback({ update: vi.fn(), metadata: {} });
        }
        return { update: vi.fn(), metadata: {} };
      });

      vi.doMock('langfuse', () => ({
        Langfuse: vi.fn().mockImplementation(() => ({
          trace: mockTrace,
          observe: vi.fn(),
          generation: vi.fn(),
          flushAsync: vi.fn().mockResolvedValue(undefined),
        })),
      }));
      
      // Reset module cache and langfuse instance
      vi.resetModules();
      const { trace, resetLangfuseInstance } = await import('./tracing');
      resetLangfuseInstance();
      
      const params = {
        id: 'test-id',
        name: 'test-trace',
        metadata: { test: true },
      };
      
      await trace(params, async () => {
        return { result: 'success' };
      });
      
      expect(mockTrace).toHaveBeenCalledWith(
        {
          id: 'test-id',
          name: 'test-trace',
          metadata: { test: true },
          tags: ['release:sprint1'],
        },
        expect.any(Function)
      );
      
      vi.doUnmock('langfuse');
    });

    it('should work without callback', async () => {
      process.env.RELEASE_TAG = 'sprint1';
      
      // Mock langfuse module
      const mockTrace = vi.fn(() => {
        return { update: vi.fn(), metadata: {} };
      });

      vi.doMock('langfuse', () => ({
        Langfuse: vi.fn().mockImplementation(() => ({
          trace: mockTrace,
          observe: vi.fn(),
          generation: vi.fn(),
          flushAsync: vi.fn().mockResolvedValue(undefined),
        })),
      }));
      
      // Reset module cache and langfuse instance
      vi.resetModules();
      const { trace, resetLangfuseInstance } = await import('./tracing');
      resetLangfuseInstance();
      
      const params = {
        id: 'test-id',
        name: 'test-trace',
      };
      
      trace(params);
      
      expect(mockTrace).toHaveBeenCalledWith(
        {
          id: 'test-id',
          name: 'test-trace',
          tags: ['release:sprint1'],
        }
      );
      
      vi.doUnmock('langfuse');
    });
  });
});