import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

// Input validation schema
const wizardInputSchema = z.object({
  name: z.string().min(1).max(100),
  headline: z.string().min(1).max(200),
  bio_length: z.enum(['short', 'medium', 'long']),
  style_adjectives: z.array(z.string()).min(1).max(10)
});

// Mock GPT response generator
function generateMockResponse(input: z.infer<typeof wizardInputSchema>) {
  const bioLengths = {
    short: `${input.name} is a ${input.headline} with a passion for creating exceptional digital experiences. Known for their ${input.style_adjectives[0] || 'innovative'} approach to problem-solving.`,
    medium: `${input.name} is a ${input.headline} with a passion for creating exceptional digital experiences. With years of experience in the industry, they bring a unique ${input.style_adjectives[0] || 'innovative'} perspective to every project. Their work is characterized by attention to detail and a commitment to excellence. ${input.name} believes in the power of technology to transform ideas into reality.`,
    long: `${input.name} is a ${input.headline} with a passion for creating exceptional digital experiences. With years of experience in the industry, they bring a unique ${input.style_adjectives[0] || 'innovative'} perspective to every project. Their work is characterized by attention to detail and a commitment to excellence.\n\n${input.name} believes in the power of technology to transform ideas into reality. Throughout their career, they have worked on diverse projects ranging from startups to enterprise solutions. Their ${input.style_adjectives.join(' and ') || 'creative'} approach has helped numerous clients achieve their goals.\n\nWhen not coding, ${input.name} enjoys staying up-to-date with the latest industry trends and contributing to open-source projects. They are passionate about mentoring others and building communities around technology.`
  };

  return {
    bio: bioLengths[input.bio_length],
    tagline: `Building ${input.style_adjectives[0] || 'amazing'} digital experiences`,
    specialties: [
      'Full Stack Development',
      'UI/UX Design',
      'Cloud Architecture',
      'AI Integration'
    ],
    color_scheme: {
      primary: '#6366F1',
      secondary: '#8B5CF6',
      accent: '#EC4899'
    },
    tone: input.style_adjectives.includes('professional') ? 'formal' : 'friendly',
    keywords: [
      ...input.style_adjectives,
      'developer',
      'portfolio',
      'innovation'
    ]
  };
}

export async function POST(request: NextRequest) {
  try {
    // Parse and validate input
    const body = await request.json();
    const validatedInput = wizardInputSchema.parse(body);

    // Generate job ID
    const jobId = crypto.randomUUID();

    // Generate mock response
    const mockResponse = generateMockResponse(validatedInput);

    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Return success response
    return NextResponse.json({
      job_id: jobId,
      status: 'success',
      data: {
        job_id: jobId,
        name: validatedInput.name,
        headline: validatedInput.headline,
        bio_length: validatedInput.bio_length,
        style_adjectives: validatedInput.style_adjectives,
        gpt_response: mockResponse,
        wizard_output: mockResponse,
        created_at: new Date().toISOString(),
        is_mock: true
      }
    }, { status: 200 });

  } catch (error) {
    console.error('Mock Wizard API error:', error);

    // Handle validation errors
    if (error instanceof z.ZodError) {
      return NextResponse.json({
        error: 'Validation error',
        details: error.errors
      }, { status: 400 });
    }

    // Handle other errors
    const message = error instanceof Error ? error.message : 'Internal server error';
    return NextResponse.json({
      error: message
    }, { status: 500 });
  }
}

// GET endpoint to retrieve mock results
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('job_id');

    if (!jobId) {
      return NextResponse.json({
        error: 'job_id parameter is required'
      }, { status: 400 });
    }

    // For demo purposes, generate a mock response
    return NextResponse.json({
      status: 'success',
      data: {
        job_id: jobId,
        name: 'Demo User',
        headline: 'Full Stack Developer',
        bio_length: 'medium',
        style_adjectives: ['modern', 'minimalist'],
        gpt_response: generateMockResponse({
          name: 'Demo User',
          headline: 'Full Stack Developer',
          bio_length: 'medium',
          style_adjectives: ['modern', 'minimalist']
        }),
        created_at: new Date().toISOString(),
        is_mock: true
      }
    }, { status: 200 });

  } catch (error) {
    console.error('Mock Wizard GET error:', error);
    return NextResponse.json({
      error: 'Internal server error'
    }, { status: 500 });
  }
}