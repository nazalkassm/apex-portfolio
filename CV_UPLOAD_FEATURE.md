# CV Upload Feature

## Overview
The CV upload feature allows users to upload their resume/CV during the portfolio creation process. The system extracts information from the CV and uses it to generate more accurate and personalized portfolio content.

## Features
- **File Upload UI**: Drag-and-drop or click-to-upload interface
- **Supported Formats**: PDF, TXT (DOC/DOCX coming soon)
- **Auto-fill**: Extracts name, headline, and other information
- **AI-Powered Parsing**: Uses AI to extract structured data from CVs
- **Integration**: CV data is used by all AI agents for content generation

## How It Works

### 1. Upload Process
1. User uploads CV file in the wizard form
2. File is sent to `/api/parse-cv` endpoint
3. Text is extracted from the file
4. AI analyzes the text to extract structured data
5. Form fields are auto-populated with extracted data

### 2. Data Extraction
The system extracts:
- **Name**: From the top of the CV
- **Professional Headline**: Job title or professional summary
- **Contact Info**: Email, phone, location
- **Experience**: Job positions with company, duration, and descriptions
- **Education**: Degrees, schools, and graduation years
- **Skills**: Technical and professional skills
- **Projects**: Personal or professional projects

### 3. AI Integration
CV data enhances AI-generated content:
- **Strategist**: Uses skills and experience to create better site structure
- **Copywriter**: Creates accurate content based on real experience
- **Designer**: Tailors design to match professional level

## Setup Instructions

### 1. Run Database Migration
Execute in Supabase SQL Editor:
```sql
-- Add CV data columns to wizard_inputs table
ALTER TABLE wizard_inputs
ADD COLUMN IF NOT EXISTS cv_text TEXT,
ADD COLUMN IF NOT EXISTS cv_data JSONB;

-- Add indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_wizard_inputs_cv_data ON wizard_inputs USING GIN (cv_data);
```

### 2. Update Prompt Template
Run the updated `scripts/populate-prompts.sql` to include CV context support.

### 3. Test the Feature
1. Start the development server: `npm run dev`
2. Navigate to the wizard page
3. Upload a CV/Resume file
4. Verify auto-fill works
5. Complete the wizard and check generated content

## API Endpoints

### POST /api/parse-cv
Parses uploaded CV files and extracts structured data.

**Request:**
- Method: POST
- Content-Type: multipart/form-data
- Body: FormData with 'cv' field containing the file

**Response:**
```json
{
  "text": "Extracted text content...",
  "extractedData": {
    "name": "John Doe",
    "headline": "Senior Developer",
    "email": "john@example.com",
    "skills": ["React", "Node.js"],
    "experience": [...],
    "education": [...],
    "projects": [...]
  },
  "fileName": "resume.pdf",
  "fileSize": 102400,
  "fileType": "application/pdf"
}
```

## File Size Limits
- Maximum file size: 10MB
- Recommended: Keep CVs under 5MB for faster processing

## Security Considerations
- Files are processed in memory, not stored permanently
- CV text is stored in database for content generation
- Sensitive information should be removed before upload

## Future Enhancements
1. Support for DOC/DOCX files
2. Better parsing for complex CV layouts
3. Image extraction from CVs with photos
4. LinkedIn profile import
5. Multiple file upload for portfolio items
6. Automatic skill categorization
7. Experience timeline visualization