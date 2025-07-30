import { NextRequest, NextResponse } from 'next/server';

// Helper function to extract text from various file types
async function extractTextFromFile(file: File): Promise<string> {
  const fileType = file.type;
  const fileName = file.name.toLowerCase();

  // For text files, just read directly
  if (fileType === 'text/plain' || fileName.endsWith('.txt')) {
    return await file.text();
  }

  // For PDF files, we'll use the AI to extract text
  // In production, you might want to use a library like pdf-parse
  if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
    // Convert to base64 for AI processing
    const buffer = await file.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');
    
    // Use OpenRouter to extract text from PDF
    const openRouterKey = process.env.OPENROUTER_API_KEY;
    if (!openRouterKey) {
      throw new Error('OpenRouter API key not configured');
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openRouterKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
        'X-Title': 'Apex Portfolio CV Parser'
      },
      body: JSON.stringify({
        model: 'anthropic/claude-3-haiku-20240307',
        messages: [
          {
            role: 'system',
            content: 'You are a CV/Resume parser. Extract all text content from the provided document and return it as plain text. Preserve the structure and formatting as much as possible.'
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Please extract all text from this CV/Resume document:'
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:application/pdf;base64,${base64}`
                }
              }
            ]
          }
        ],
        temperature: 0.1,
        max_tokens: 4000
      })
    });

    if (!response.ok) {
      throw new Error('Failed to process PDF');
    }

    const data = await response.json();
    return data.choices[0].message.content;
  }

  // For DOC/DOCX files, we'll also use AI
  if (fileType === 'application/msword' || 
      fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      fileName.endsWith('.doc') || fileName.endsWith('.docx')) {
    // For now, return a message that these formats need special handling
    throw new Error('DOC/DOCX files are not yet supported. Please upload a PDF or TXT file.');
  }

  throw new Error('Unsupported file type. Please upload a PDF or TXT file.');
}

// Helper function to extract structured data from CV text
function extractStructuredData(text: string): any {
  const data: any = {
    name: null,
    headline: null,
    email: null,
    phone: null,
    location: null,
    summary: null,
    experience: [],
    education: [],
    skills: [],
    projects: []
  };

  // Extract name (usually at the top)
  const lines = text.split('\n').filter(line => line.trim());
  if (lines.length > 0 && lines[0]) {
    // First non-empty line is often the name
    const potentialName = lines[0].trim();
    if (potentialName.length < 50 && !potentialName.includes('@')) {
      data.name = potentialName;
    }
  }

  // Extract email
  const emailMatch = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  if (emailMatch) {
    data.email = emailMatch[1];
  }

  // Extract phone
  const phoneMatch = text.match(/(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  if (phoneMatch) {
    data.phone = phoneMatch[0];
  }

  // Extract headline/title (often near the name)
  const titleKeywords = ['software', 'engineer', 'developer', 'designer', 'manager', 'analyst', 'consultant', 'specialist'];
  for (let i = 1; i < Math.min(5, lines.length); i++) {
    const currentLine = lines[i];
    if (currentLine) {
      const line = currentLine.toLowerCase();
      if (titleKeywords.some(keyword => line.includes(keyword))) {
        data.headline = currentLine.trim();
        break;
      }
    }
  }

  // Extract sections
  const sectionRegex = /(experience|employment|work history|education|skills|projects|summary|objective|profile)/i;
  const sections: { [key: string]: string } = {};
  let currentSection = '';
  let currentContent: string[] = [];

  lines.forEach(line => {
    const sectionMatch = line.match(sectionRegex);
    if (sectionMatch && sectionMatch[1]) {
      if (currentSection && currentContent.length > 0) {
        sections[currentSection] = currentContent.join('\n');
      }
      const matchedSection = sectionMatch[1];
      currentSection = matchedSection.toLowerCase();
      currentContent = [];
    } else if (currentSection) {
      currentContent.push(line);
    }
  });

  // Save the last section
  if (currentSection && currentContent.length > 0) {
    sections[currentSection] = currentContent.join('\n');
  }

  // Extract summary
  if (sections.summary || sections.objective || sections.profile) {
    data.summary = sections.summary || sections.objective || sections.profile;
  }

  // Extract skills
  if (sections.skills) {
    // Skills are often comma or bullet-separated
    const skillsText = sections.skills;
    const skills = skillsText
      .split(/[,•·\n]/)
      .map(s => s.trim())
      .filter(s => s.length > 0 && s.length < 50);
    data.skills = skills;
  }

  return data;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('cv') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No file uploaded' },
        { status: 400 }
      );
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File size exceeds 10MB limit' },
        { status: 400 }
      );
    }

    // Extract text from file
    let text = '';
    try {
      text = await extractTextFromFile(file);
    } catch (error) {
      console.error('Error extracting text:', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Failed to extract text from file' },
        { status: 400 }
      );
    }

    // Extract structured data
    const extractedData = extractStructuredData(text);

    // Use AI to improve extraction if we have the text
    if (text && process.env.OPENROUTER_API_KEY) {
      try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
            'X-Title': 'Apex Portfolio CV Parser'
          },
          body: JSON.stringify({
            model: 'anthropic/claude-3-haiku-20240307',
            messages: [
              {
                role: 'system',
                content: `You are a CV/Resume parser. Extract structured information from the CV text and return it as JSON.
                The JSON should have this structure:
                {
                  "name": "Full Name",
                  "headline": "Professional Title/Headline",
                  "email": "email@example.com",
                  "phone": "+1234567890",
                  "location": "City, Country",
                  "summary": "Professional summary or objective",
                  "experience": [
                    {
                      "title": "Job Title",
                      "company": "Company Name",
                      "duration": "Start - End",
                      "description": "Job description and achievements"
                    }
                  ],
                  "education": [
                    {
                      "degree": "Degree Name",
                      "school": "School Name",
                      "year": "Graduation Year"
                    }
                  ],
                  "skills": ["Skill1", "Skill2"],
                  "projects": [
                    {
                      "name": "Project Name",
                      "description": "Project description",
                      "technologies": ["Tech1", "Tech2"]
                    }
                  ]
                }`
              },
              {
                role: 'user',
                content: `Extract structured information from this CV:\n\n${text.substring(0, 3000)}`
              }
            ],
            temperature: 0.1,
            max_tokens: 2000,
            response_format: { type: 'json_object' }
          })
        });

        if (response.ok) {
          const aiData = await response.json();
          const aiExtracted = JSON.parse(aiData.choices[0].message.content);
          
          // Merge AI extraction with basic extraction
          Object.assign(extractedData, aiExtracted);
        }
      } catch (aiError) {
        console.error('AI extraction error:', aiError);
        // Continue with basic extraction
      }
    }

    return NextResponse.json({
      text: text.substring(0, 5000), // Return first 5000 chars for reference
      extractedData,
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type
    });

  } catch (error) {
    console.error('CV parsing error:', error);
    return NextResponse.json(
      { error: 'Failed to parse CV' },
      { status: 500 }
    );
  }
}