import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { 
  generateHeroImage, 
  OpenAIProvider, 
  RunPodProvider, 
  ImageGenerationFactory,
  ImageGenerationConfig 
} from './image_gen';

// Mock axios
vi.mock('axios', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn()
  }
}));

// Mock Supabase
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        getPublicUrl: vi.fn()
      }))
    }
  }))
}));

describe('Image Generation Module', () => {
  let mockAxios: any;
  let mockSupabase: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAxios = vi.mocked((await import('axios')).default);
    const { createClient } = vi.mocked(await import('@supabase/supabase-js'));
    mockSupabase = {
      storage: {
        from: vi.fn(() => ({
          upload: vi.fn().mockResolvedValue({ data: {}, error: null }),
          getPublicUrl: vi.fn().mockReturnValue({ 
            data: { publicUrl: 'https://example.supabase.co/storage/v1/object/public/hero-images/test-job-hero.png' } 
          })
        }))
      }
    };
    createClient.mockReturnValue(mockSupabase);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('OpenAIProvider', () => {
    it('should generate image with DALLE-3', async () => {
      const provider = new OpenAIProvider('test-api-key');
      
      mockAxios.post.mockResolvedValueOnce({
        data: {
          data: [{
            url: 'https://openai-generated-image.png'
          }]
        }
      });

      const result = await provider.generateImage('A modern tech portfolio', 'minimalist');

      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.openai.com/v1/images/generations',
        {
          model: 'dall-e-3',
          prompt: 'A modern tech portfolio. Style: minimalist. High quality, professional, suitable for a portfolio website hero image.',
          n: 1,
          size: '1792x1024',
          quality: 'hd',
          response_format: 'url'
        },
        {
          headers: {
            'Authorization': 'Bearer test-api-key',
            'Content-Type': 'application/json'
          },
          timeout: 60000
        }
      );

      expect(result.url).toBe('https://openai-generated-image.png');
      expect(result.tempUrl).toBe('https://openai-generated-image.png');
    });

    it('should throw error when API key is missing', () => {
      expect(() => new OpenAIProvider('')).toThrow('OpenAI API key is required');
    });

    it('should return correct provider name', () => {
      const provider = new OpenAIProvider('test-api-key');
      expect(provider.getName()).toBe('OpenAI DALLE-3');
    });
  });

  describe('RunPodProvider', () => {
    it('should generate image with SDXL', async () => {
      const provider = new RunPodProvider('test-api-key');
      
      mockAxios.post.mockResolvedValueOnce({
        data: {
          output: {
            image: 'base64encodedimagedata'
          }
        }
      });

      const result = await provider.generateImage('A creative portfolio hero', 'futuristic');

      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.runpod.ai/v2/sdxl-turbo/runsync',
        {
          input: {
            prompt: 'A creative portfolio hero, futuristic style, high resolution, professional portfolio hero image, masterpiece, best quality',
            negative_prompt: 'low quality, blurry, pixelated, watermark, text, logo',
            width: 1792,
            height: 1024,
            num_inference_steps: 25,
            guidance_scale: 7.5,
            scheduler: 'DPMSolverMultistepScheduler'
          }
        },
        {
          headers: {
            'Authorization': 'Bearer test-api-key',
            'Content-Type': 'application/json'
          },
          timeout: 120000
        }
      );

      expect(result.url).toBe('data:image/png;base64,base64encodedimagedata');
      expect(result.tempUrl).toBeUndefined();
    });

    it('should throw error when no image is generated', async () => {
      const provider = new RunPodProvider('test-api-key');
      
      mockAxios.post.mockResolvedValueOnce({
        data: {
          output: {}
        }
      });

      await expect(provider.generateImage('Test', 'test')).rejects.toThrow('No image generated from RunPod');
    });

    it('should use custom endpoint ID', async () => {
      const provider = new RunPodProvider('test-api-key', 'custom-endpoint');
      
      mockAxios.post.mockResolvedValueOnce({
        data: {
          output: {
            image: 'base64data'
          }
        }
      });

      await provider.generateImage('Test', 'test');

      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.runpod.ai/v2/custom-endpoint/runsync',
        expect.any(Object),
        expect.any(Object)
      );
    });

    it('should return correct provider name', () => {
      const provider = new RunPodProvider('test-api-key');
      expect(provider.getName()).toBe('RunPod SDXL');
    });
  });

  describe('ImageGenerationFactory', () => {
    it('should create OpenAI provider when OpenAI key is available', () => {
      const config: Partial<ImageGenerationConfig> = {
        openaiApiKey: 'openai-key',
        runpodApiKey: 'runpod-key'
      };

      const provider = ImageGenerationFactory.createProvider(config);
      expect(provider).toBeInstanceOf(OpenAIProvider);
      expect(provider.getName()).toBe('OpenAI DALLE-3');
    });

    it('should create RunPod provider when only RunPod key is available', () => {
      const config: Partial<ImageGenerationConfig> = {
        runpodApiKey: 'runpod-key'
      };

      const provider = ImageGenerationFactory.createProvider(config);
      expect(provider).toBeInstanceOf(RunPodProvider);
      expect(provider.getName()).toBe('RunPod SDXL');
    });

    it('should throw error when no API keys are available', () => {
      const config: Partial<ImageGenerationConfig> = {};

      expect(() => ImageGenerationFactory.createProvider(config)).toThrow(
        'No image generation provider API key found. Set either OPENAI_API_KEY or RUNPOD_API_KEY'
      );
    });
  });

  describe('generateHeroImage', () => {
    it('should generate and upload hero image using OpenAI', async () => {
      // Mock environment variables
      process.env.OPENAI_API_KEY = 'test-openai-key';
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
      process.env.SUPABASE_SERVICE_KEY = 'test-service-key';

      // Mock OpenAI response
      mockAxios.post.mockResolvedValueOnce({
        data: {
          data: [{
            url: 'https://openai-image.png'
          }]
        }
      });

      // Mock image download
      mockAxios.get.mockResolvedValueOnce({
        data: Buffer.from('fake-image-data')
      });

      const result = await generateHeroImage(
        'A professional developer portfolio',
        'modern minimalist',
        'test-job-123'
      );

      // Verify OpenAI API was called
      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.openai.com/v1/images/generations',
        expect.objectContaining({
          model: 'dall-e-3',
          prompt: expect.stringContaining('A professional developer portfolio')
        }),
        expect.any(Object)
      );

      // Verify image was downloaded
      expect(mockAxios.get).toHaveBeenCalledWith(
        'https://openai-image.png',
        { responseType: 'arraybuffer', timeout: 30000 }
      );

      // Verify Supabase upload
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('hero-images');
      expect(mockSupabase.storage.from().upload).toHaveBeenCalledWith(
        'test-job-123-hero.png',
        expect.any(Buffer),
        { contentType: 'image/png', upsert: true }
      );

      // Verify result
      expect(result).toEqual({
        url: 'https://example.supabase.co/storage/v1/object/public/hero-images/test-job-hero.png',
        provider: 'OpenAI DALLE-3',
        prompt: 'A professional developer portfolio',
        style: 'modern minimalist'
      });

      // Clean up
      delete process.env.OPENAI_API_KEY;
    });

    it('should generate and upload hero image using RunPod', async () => {
      // Mock environment variables (no OpenAI key)
      process.env.RUNPOD_API_KEY = 'test-runpod-key';
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
      process.env.SUPABASE_SERVICE_KEY = 'test-service-key';

      // Mock RunPod response
      mockAxios.post.mockResolvedValueOnce({
        data: {
          output: {
            image: 'base64imagedata'
          }
        }
      });

      const result = await generateHeroImage(
        'A creative portfolio',
        'cyberpunk',
        'test-job-456'
      );

      // Verify RunPod API was called
      expect(mockAxios.post).toHaveBeenCalledWith(
        expect.stringContaining('runpod.ai'),
        expect.objectContaining({
          input: expect.objectContaining({
            prompt: expect.stringContaining('A creative portfolio')
          })
        }),
        expect.any(Object)
      );

      // Verify Supabase upload (with base64 data)
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('hero-images');
      expect(mockSupabase.storage.from().upload).toHaveBeenCalledWith(
        'test-job-456-hero.png',
        expect.any(Buffer),
        { contentType: 'image/png', upsert: true }
      );

      // Verify result
      expect(result).toEqual({
        url: 'https://example.supabase.co/storage/v1/object/public/hero-images/test-job-hero.png',
        provider: 'RunPod SDXL',
        prompt: 'A creative portfolio',
        style: 'cyberpunk'
      });

      // Clean up
      delete process.env.RUNPOD_API_KEY;
    });

    it('should handle Supabase upload errors', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      
      // Mock successful image generation
      mockAxios.post.mockResolvedValueOnce({
        data: {
          data: [{
            url: 'https://test-image.png'
          }]
        }
      });

      mockAxios.get.mockResolvedValueOnce({
        data: Buffer.from('image-data')
      });

      // Mock Supabase upload error
      mockSupabase.storage.from().upload.mockResolvedValueOnce({
        data: null,
        error: { message: 'Upload failed' }
      });

      await expect(generateHeroImage('Test', 'test', 'job-123')).rejects.toThrow(
        'Failed to upload hero image: Upload failed'
      );

      delete process.env.OPENAI_API_KEY;
    });

    it('should use provided config over environment variables', async () => {
      // Set environment variables
      process.env.OPENAI_API_KEY = 'env-openai-key';
      process.env.RUNPOD_API_KEY = 'env-runpod-key';

      // Provide config with RunPod key only
      const config: Partial<ImageGenerationConfig> = {
        runpodApiKey: 'config-runpod-key',
        supabaseUrl: 'https://config.supabase.co',
        supabaseServiceKey: 'config-service-key'
      };

      // Mock RunPod response
      mockAxios.post.mockResolvedValueOnce({
        data: {
          output: {
            image: 'base64data'
          }
        }
      });

      await generateHeroImage('Test', 'test', 'job-789', config);

      // Verify RunPod was called (not OpenAI)
      expect(mockAxios.post).toHaveBeenCalledWith(
        expect.stringContaining('runpod.ai'),
        expect.any(Object),
        expect.objectContaining({
          headers: {
            'Authorization': 'Bearer config-runpod-key',
            'Content-Type': 'application/json'
          }
        })
      );

      // Clean up
      delete process.env.OPENAI_API_KEY;
      delete process.env.RUNPOD_API_KEY;
    });
  });

  describe('Integration test with mocked hero.png URL', () => {
    it('should return mocked hero.png URL as per acceptance criteria', async () => {
      // This test specifically addresses the acceptance criteria:
      // "Unit test mocks provider returning hero.png URL"
      
      process.env.OPENAI_API_KEY = 'test-key';

      // Mock provider to return hero.png
      mockAxios.post.mockResolvedValueOnce({
        data: {
          data: [{
            url: 'https://example.com/hero.png'
          }]
        }
      });

      mockAxios.get.mockResolvedValueOnce({
        data: Buffer.from('mocked-hero-image')
      });

      // Mock Supabase to return hero.png URL
      mockSupabase.storage.from().getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://test.supabase.co/storage/v1/object/public/hero-images/hero.png' }
      });

      const result = await generateHeroImage(
        'Test hero image',
        'test style',
        'test-job'
      );

      expect(result.url).toContain('hero.png');
      expect(result.url).toBe('https://test.supabase.co/storage/v1/object/public/hero-images/hero.png');

      delete process.env.OPENAI_API_KEY;
    });
  });
});