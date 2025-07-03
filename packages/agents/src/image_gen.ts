import { createClient } from '@supabase/supabase-js';
import axios from 'axios';

// Image generation provider interface
export interface ImageGenerationProvider {
  generateImage(prompt: string, style: string): Promise<{ url: string; tempUrl?: string }>;
  getName(): string;
}

// Configuration for providers
export interface ImageGenerationConfig {
  openaiApiKey?: string;
  runpodApiKey?: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
}

// Image generation result
export interface ImageGenerationResult {
  url: string; // Final Supabase storage URL
  provider: string;
  prompt: string;
  style: string;
}

// OpenAI DALLE-3 Provider
export class OpenAIProvider implements ImageGenerationProvider {
  private apiKey: string;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('OpenAI API key is required');
    }
    this.apiKey = apiKey;
  }

  async generateImage(prompt: string, style: string): Promise<{ url: string; tempUrl?: string }> {
    const enhancedPrompt = `${prompt}. Style: ${style}. High quality, professional, suitable for a portfolio website hero image.`;
    
    const response = await axios.post(
      'https://api.openai.com/v1/images/generations',
      {
        model: 'dall-e-3',
        prompt: enhancedPrompt,
        n: 1,
        size: '1792x1024', // Wide format for hero images
        quality: 'hd',
        response_format: 'url'
      },
      {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    );

    return {
      url: response.data.data[0].url,
      tempUrl: response.data.data[0].url
    };
  }

  getName(): string {
    return 'OpenAI DALLE-3';
  }
}

// RunPod SDXL Provider
export class RunPodProvider implements ImageGenerationProvider {
  private apiKey: string;
  private endpointId: string;

  constructor(apiKey: string, endpointId: string = 'sdxl-turbo') {
    if (!apiKey) {
      throw new Error('RunPod API key is required');
    }
    this.apiKey = apiKey;
    this.endpointId = endpointId;
  }

  async generateImage(prompt: string, style: string): Promise<{ url: string; tempUrl?: string }> {
    const enhancedPrompt = `${prompt}, ${style} style, high resolution, professional portfolio hero image, masterpiece, best quality`;
    
    // RunPod serverless endpoint call
    const response = await axios.post(
      `https://api.runpod.ai/v2/${this.endpointId}/runsync`,
      {
        input: {
          prompt: enhancedPrompt,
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
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 120000 // 2 minutes for SDXL generation
      }
    );

    // RunPod returns base64 encoded image
    if (response.data.output && response.data.output.image) {
      return {
        url: `data:image/png;base64,${response.data.output.image}`
      };
    }

    throw new Error('No image generated from RunPod');
  }

  getName(): string {
    return 'RunPod SDXL';
  }
}

// Factory for creating providers
export class ImageGenerationFactory {
  static createProvider(config: Partial<ImageGenerationConfig>): ImageGenerationProvider {
    // Prefer OpenAI if available
    if (config.openaiApiKey) {
      return new OpenAIProvider(config.openaiApiKey);
    }
    
    // Fall back to RunPod
    if (config.runpodApiKey) {
      return new RunPodProvider(config.runpodApiKey);
    }
    
    throw new Error('No image generation provider API key found. Set either OPENAI_API_KEY or RUNPOD_API_KEY');
  }
}

// Main image generation function
export async function generateHeroImage(
  prompt: string,
  style: string,
  jobId: string,
  config?: Partial<ImageGenerationConfig>
): Promise<ImageGenerationResult> {
  // Get configuration from environment if not provided
  const finalConfig: ImageGenerationConfig = {
    supabaseUrl: config?.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL!,
    supabaseServiceKey: config?.supabaseServiceKey || process.env.SUPABASE_SERVICE_KEY!
  };
  
  const openaiKey = config?.openaiApiKey || process.env.OPENAI_API_KEY;
  const runpodKey = config?.runpodApiKey || process.env.RUNPOD_API_KEY;
  
  if (openaiKey) finalConfig.openaiApiKey = openaiKey;
  if (runpodKey) finalConfig.runpodApiKey = runpodKey;

  // Create provider
  const provider = ImageGenerationFactory.createProvider(finalConfig);
  console.log(`[ImageGen] Using provider: ${provider.getName()}`);

  // Generate image
  console.log(`[ImageGen] Generating hero image with prompt: "${prompt}" and style: "${style}"`);
  const { url: imageUrl, tempUrl } = await provider.generateImage(prompt, style);

  // Initialize Supabase client
  const supabase = createClient(
    finalConfig.supabaseUrl,
    finalConfig.supabaseServiceKey
  );

  // Download image data
  let imageBuffer: Buffer;
  
  if (imageUrl.startsWith('data:image')) {
    // Handle base64 data URL (from RunPod)
    const base64Data = imageUrl.split(',')[1];
    if (!base64Data) {
      throw new Error('Invalid base64 data URL');
    }
    imageBuffer = Buffer.from(base64Data, 'base64');
  } else {
    // Handle URL (from OpenAI)
    const imageResponse = await axios.get(tempUrl || imageUrl, { 
      responseType: 'arraybuffer',
      timeout: 30000
    });
    imageBuffer = Buffer.from(imageResponse.data);
  }

  // Upload to Supabase Storage
  const fileName = `${jobId}-hero.png`;
  const { error: uploadError } = await supabase.storage
    .from('hero-images')
    .upload(fileName, imageBuffer, {
      contentType: 'image/png',
      upsert: true
    });

  if (uploadError) {
    throw new Error(`Failed to upload hero image: ${uploadError.message}`);
  }

  // Get public URL
  const { data: { publicUrl } } = supabase.storage
    .from('hero-images')
    .getPublicUrl(fileName);

  console.log(`[ImageGen] Hero image generated and uploaded: ${publicUrl}`);

  return {
    url: publicUrl,
    provider: provider.getName(),
    prompt,
    style
  };
}

// Generate OG image (1200x630) for social sharing
export async function generateOGImage(
  prompt: string,
  jobId: string,
  config?: Partial<ImageGenerationConfig>
): Promise<ImageGenerationResult> {
  // Get configuration from environment if not provided
  const finalConfig: ImageGenerationConfig = {
    supabaseUrl: config?.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL!,
    supabaseServiceKey: config?.supabaseServiceKey || process.env.SUPABASE_SERVICE_KEY!
  };
  
  const openaiKey = config?.openaiApiKey || process.env.OPENAI_API_KEY;
  const runpodKey = config?.runpodApiKey || process.env.RUNPOD_API_KEY;
  
  if (openaiKey) finalConfig.openaiApiKey = openaiKey;
  if (runpodKey) finalConfig.runpodApiKey = runpodKey;

  // Create provider
  const provider = ImageGenerationFactory.createProvider(finalConfig);
  console.log(`[ImageGen] Using provider: ${provider.getName()} for OG image`);

  // Enhance prompt for OG image specifics
  const ogPrompt = `${prompt}. Optimized for social media sharing, clean composition, suitable for 1200x630 aspect ratio.`;

  // Generate image with OG dimensions
  let imageUrl: string;
  let tempUrl: string | undefined;

  if (provider instanceof OpenAIProvider) {
    // DALL-E 3 doesn't support exact 1200x630, use closest size
    const response = await axios.post(
      'https://api.openai.com/v1/images/generations',
      {
        model: 'dall-e-3',
        prompt: ogPrompt,
        n: 1,
        size: '1792x1024', // Will be cropped/resized
        quality: 'standard',
        response_format: 'url'
      },
      {
        headers: {
          'Authorization': `Bearer ${(provider as any).apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    );
    imageUrl = response.data.data[0].url;
    tempUrl = imageUrl;
  } else if (provider instanceof RunPodProvider) {
    // RunPod can generate exact dimensions
    const response = await axios.post(
      `https://api.runpod.ai/v2/${(provider as any).endpointId}/runsync`,
      {
        input: {
          prompt: ogPrompt,
          negative_prompt: 'low quality, blurry, pixelated, watermark, text, logo',
          width: 1200,
          height: 630,
          num_inference_steps: 25,
          guidance_scale: 7.5,
          scheduler: 'DPMSolverMultistepScheduler'
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${(provider as any).apiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 120000
      }
    );
    
    if (response.data.output && response.data.output.image) {
      imageUrl = `data:image/png;base64,${response.data.output.image}`;
    } else {
      throw new Error('No image generated from RunPod');
    }
  } else {
    throw new Error('Unsupported provider for OG image generation');
  }

  // Initialize Supabase client
  const supabase = createClient(
    finalConfig.supabaseUrl,
    finalConfig.supabaseServiceKey
  );

  // Download image data
  let imageBuffer: Buffer;
  
  if (imageUrl.startsWith('data:image')) {
    // Handle base64 data URL (from RunPod)
    const base64Data = imageUrl.split(',')[1];
    if (!base64Data) {
      throw new Error('Invalid base64 data URL');
    }
    imageBuffer = Buffer.from(base64Data, 'base64');
  } else {
    // Handle URL (from OpenAI)
    const imageResponse = await axios.get(tempUrl || imageUrl, { 
      responseType: 'arraybuffer',
      timeout: 30000
    });
    imageBuffer = Buffer.from(imageResponse.data);
  }

  // Save to public directory for Next.js static serving
  const fs = await import('fs/promises');
  const path = await import('path');
  const fileName = `${jobId}.jpg`;
  const publicDir = path.join(process.cwd(), 'apps/web/public/og');
  
  // Ensure directory exists
  await fs.mkdir(publicDir, { recursive: true });
  
  // Write file
  const filePath = path.join(publicDir, fileName);
  await fs.writeFile(filePath, imageBuffer);

  // Also upload to Supabase Storage for backup
  const { error: uploadError } = await supabase.storage
    .from('og-images')
    .upload(fileName, imageBuffer, {
      contentType: 'image/jpeg',
      upsert: true
    });

  if (uploadError) {
    console.error(`[ImageGen] Failed to upload OG image to Supabase: ${uploadError.message}`);
  }

  console.log(`[ImageGen] OG image generated and saved: /og/${fileName}`);

  // Store metadata in database
  const { error: dbError } = await supabase
    .from('image_generations')
    .insert([{
      job_id: jobId,
      prompt: ogPrompt,
      width: 1200,
      height: 630,
      file_path: `/og/${fileName}`,
      model_used: provider.getName(),
      status: 'completed'
    }]);

  if (dbError) {
    console.error('[ImageGen] Database error:', dbError);
  }

  return {
    url: `/og/${fileName}`,
    provider: provider.getName(),
    prompt: ogPrompt,
    style: 'og-image'
  };
}

// Generate OG image from copywriter output
export async function generateOGImageFromCopywriter(
  jobId: string,
  config?: Partial<ImageGenerationConfig>
): Promise<ImageGenerationResult | null> {
  const supabaseUrl = config?.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseServiceKey = config?.supabaseServiceKey || process.env.SUPABASE_SERVICE_KEY!;
  
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    // Fetch the OG image prompt from copywriter output
    const { data, error } = await supabase
      .from('copywriter_outputs')
      .select('og_image_prompt')
      .eq('job_id', jobId)
      .not('og_image_prompt', 'is', null)
      .limit(1)
      .single();

    if (error || !data) {
      console.log(`[ImageGen] No OG image prompt found for job ${jobId}`);
      return null;
    }

    // Generate the OG image
    return await generateOGImage(data.og_image_prompt, jobId, config);

  } catch (error) {
    console.error('[ImageGen] Error generating OG image from copywriter:', error);
    throw error;
  }
}

// Export for convenience
export default generateHeroImage;