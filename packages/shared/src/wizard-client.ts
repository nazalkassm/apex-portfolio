import axios, { AxiosInstance, AxiosError } from 'axios';

export interface WizardInput {
  name: string;
  headline: string;
  bio_length: 'short' | 'medium' | 'long';
  style_adjectives: string[];
}

export interface WizardResponse {
  job_id: string;
  status: 'success' | 'error';
  data?: {
    id: number;
    job_id: string;
    name: string;
    headline: string;
    bio_length: string;
    style_adjectives: string[];
    prompt_version: string;
    gpt_response: {
      bio: string;
      tagline: string;
      specialties: string[];
      color_scheme: {
        primary: string;
        secondary: string;
        accent: string;
      };
      tone: string;
      keywords: string[];
    };
    created_at: string;
    updated_at: string;
  };
  error?: string;
  details?: any;
}

export interface WizardGetResponse {
  status: 'success' | 'error';
  data?: WizardResponse['data'];
  error?: string;
}

export class WizardClientError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public details?: any
  ) {
    super(message);
    this.name = 'WizardClientError';
  }
}

export class WizardClient {
  private client: AxiosInstance;

  constructor(baseURL?: string) {
    this.client = axios.create({
      baseURL: baseURL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
      timeout: 35000, // 35 seconds to account for GPT-4o call
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response) {
          const data = error.response.data as any;
          throw new WizardClientError(
            data.error || 'Request failed',
            error.response.status,
            data.details
          );
        } else if (error.request) {
          throw new WizardClientError('No response from server');
        } else {
          throw new WizardClientError(error.message);
        }
      }
    );
  }

  /**
   * Create a new wizard configuration
   * @param input The wizard input parameters
   * @returns Promise with the wizard response containing job_id
   */
  async createWizard(input: WizardInput): Promise<WizardResponse> {
    const response = await this.client.post<WizardResponse>('/api/wizard', input);
    return response.data;
  }

  /**
   * Get wizard configuration by job ID
   * @param jobId The job ID to retrieve
   * @returns Promise with the wizard configuration data
   */
  async getWizard(jobId: string): Promise<WizardGetResponse> {
    const response = await this.client.get<WizardGetResponse>('/api/wizard', {
      params: { job_id: jobId }
    });
    return response.data;
  }

  /**
   * Create wizard and poll for completion (convenience method)
   * @param input The wizard input parameters
   * @param maxAttempts Maximum number of polling attempts (default: 1, no polling)
   * @param delayMs Delay between polling attempts in milliseconds (default: 1000)
   * @returns Promise with the complete wizard data
   */
  async createAndWaitForWizard(
    input: WizardInput,
    maxAttempts: number = 1,
    delayMs: number = 1000
  ): Promise<WizardResponse['data']> {
    // Create the wizard
    const createResponse = await this.createWizard(input);
    
    if (createResponse.status === 'error') {
      throw new WizardClientError(createResponse.error || 'Failed to create wizard');
    }

    // If data is already available, return it
    if (createResponse.data) {
      return createResponse.data;
    }

    // Poll for completion if needed
    const jobId = createResponse.job_id;
    let attempts = 0;

    while (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
      
      const getResponse = await this.getWizard(jobId);
      
      if (getResponse.status === 'success' && getResponse.data) {
        return getResponse.data;
      }
      
      attempts++;
    }

    throw new WizardClientError(`Wizard not ready after ${maxAttempts} attempts`);
  }
}

// Export a singleton instance for convenience
export const wizardClient = new WizardClient();

// Re-export for convenience
export default WizardClient;