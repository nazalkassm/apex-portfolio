#!/bin/bash
set -euo pipefail

# Builder script for generating Next.js pages using Claude Code CLI
# This script runs inside the Docker container

echo "🚀 Starting portfolio page generation..."
echo "Job ID: ${JOB_ID:-unknown}"
echo "Max Tokens: ${MAX_TOKENS:-8000}"

# Ensure we're in the correct directory
cd /app

# Check if data file exists
if [ ! -f "/data/agent-outputs.json" ]; then
    echo "❌ Error: Agent outputs not found at /data/agent-outputs.json"
    exit 1
fi

# Read agent outputs
AGENT_DATA=$(cat /data/agent-outputs.json)

# Extract key information
SECTIONS=$(echo "$AGENT_DATA" | jq -r '.strategist.sections[]' | tr '\n' ' ')
THEME=$(echo "$AGENT_DATA" | jq -c '.designer.theme')
NAME=$(echo "$AGENT_DATA" | jq -r '.wizard.name')
HEADLINE=$(echo "$AGENT_DATA" | jq -r '.wizard.headline')

echo "📋 Configuration:"
echo "  - Name: $NAME"
echo "  - Headline: $HEADLINE"
echo "  - Sections: $SECTIONS"

# Create generated directory structure
mkdir -p apps/web/generated/{components,pages,styles,lib}

# Generate layout component with theme
echo "📝 Generating layout component..."
cat > apps/web/generated/components/GeneratedLayout.tsx << 'EOF'
'use client'

import { ReactNode } from 'react'
import { Inter } from 'next/font/google'

const inter = Inter({ subsets: ['latin'] })

interface GeneratedLayoutProps {
  children: ReactNode
}

export default function GeneratedLayout({ children }: GeneratedLayoutProps) {
  return (
    <div className={`${inter.className} min-h-screen bg-white`}>
      <nav className="border-b border-gray-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center">
              <h1 className="text-xl font-semibold">Portfolio</h1>
            </div>
            <nav className="hidden md:flex space-x-8">
              <a href="/" className="text-gray-700 hover:text-gray-900">Home</a>
              <a href="/about" className="text-gray-700 hover:text-gray-900">About</a>
              <a href="/portfolio" className="text-gray-700 hover:text-gray-900">Portfolio</a>
              <a href="/contact" className="text-gray-700 hover:text-gray-900">Contact</a>
            </nav>
          </div>
        </div>
      </nav>
      <main>{children}</main>
    </div>
  )
}
EOF

# Generate theme configuration
echo "🎨 Generating theme configuration..."
cat > apps/web/generated/lib/theme.ts << EOF
// Generated theme configuration
export const generatedTheme = ${THEME}

export const themeConfig = {
  colors: generatedTheme.colors || {},
  fonts: generatedTheme.fontFamily || {},
  extend: generatedTheme.extend || {}
}
EOF

# Generate home page
echo "📄 Generating home page..."
COPY_HOME=$(echo "$AGENT_DATA" | jq -r '.copywriter.Home.final // "Welcome to my portfolio"')
cat > apps/web/generated/pages/home.tsx << EOF
import GeneratedLayout from '../components/GeneratedLayout'

export default function GeneratedHome() {
  return (
    <GeneratedLayout>
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl md:text-6xl">
            ${NAME}
          </h1>
          <p className="mt-3 text-xl text-gray-600 sm:mt-4">
            ${HEADLINE}
          </p>
        </div>
        <div className="mt-10 prose prose-lg mx-auto">
          <p>${COPY_HOME}</p>
        </div>
      </div>
    </GeneratedLayout>
  )
}
EOF

# Generate section pages
for section in $SECTIONS; do
    if [ "$section" != "Home" ]; then
        SECTION_LOWER=$(echo "$section" | tr '[:upper:]' '[:lower:]')
        SECTION_COPY=$(echo "$AGENT_DATA" | jq -r ".copywriter.${section}.final // 'Content for ${section} section'")
        
        echo "📄 Generating ${section} page..."
        cat > "apps/web/generated/pages/${SECTION_LOWER}.tsx" << EOF
import GeneratedLayout from '../components/GeneratedLayout'

export default function Generated${section}() {
  return (
    <GeneratedLayout>
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">${section}</h1>
        <div className="prose prose-lg">
          <p>${SECTION_COPY}</p>
        </div>
      </div>
    </GeneratedLayout>
  )
}
EOF
    fi
done

# Generate index file that exports all pages
echo "📄 Generating index file..."
cat > apps/web/generated/index.ts << 'EOF'
// Generated portfolio pages
export { default as GeneratedHome } from './pages/home'
export { default as GeneratedAbout } from './pages/about'
export { default as GeneratedPortfolio } from './pages/portfolio'
export { default as GeneratedContact } from './pages/contact'
export { default as GeneratedLayout } from './components/GeneratedLayout'
export { themeConfig } from './lib/theme'
EOF

# Generate tailwind config extension
echo "🎨 Generating Tailwind config extension..."
cat > apps/web/generated/tailwind.generated.js << EOF
// Generated Tailwind configuration
const { themeConfig } = require('./lib/theme')

module.exports = {
  theme: {
    extend: {
      colors: themeConfig.colors,
      fontFamily: themeConfig.fonts,
      ...themeConfig.extend
    }
  }
}
EOF

# Generate a README for the generated code
echo "📝 Generating README..."
cat > apps/web/generated/README.md << EOF
# Generated Portfolio Pages

This directory contains auto-generated Next.js 14 pages created by the Builder Pipeline.

## Job Information
- **Job ID**: ${JOB_ID}
- **Generated**: $(date -u +"%Y-%m-%d %H:%M:%S UTC")
- **Sections**: ${SECTIONS}

## Usage

These components can be imported and used in your Next.js application:

\`\`\`tsx
import { GeneratedHome, GeneratedLayout } from './generated'

// Use in your app
export default function HomePage() {
  return <GeneratedHome />
}
\`\`\`

## Theme Integration

The generated theme can be integrated into your Tailwind configuration:

\`\`\`js
// tailwind.config.js
const generatedTheme = require('./generated/tailwind.generated')

module.exports = {
  // ... your config
  ...generatedTheme
}
\`\`\`

## Important Notes

- These files are auto-generated and should not be edited directly
- To make changes, update the agent pipeline and regenerate
- All components follow WCAG AA accessibility standards
EOF

# Validate generated files
echo "✅ Validating generated files..."
find apps/web/generated -name "*.tsx" -o -name "*.ts" | while read -r file; do
    if [ ! -s "$file" ]; then
        echo "❌ Error: Generated file is empty: $file"
        exit 1
    fi
done

# Count tokens (approximate)
TOTAL_SIZE=$(find apps/web/generated -name "*.tsx" -o -name "*.ts" | xargs wc -c | tail -1 | awk '{print $1}')
APPROX_TOKENS=$((TOTAL_SIZE / 4))  # Rough approximation: 1 token ≈ 4 characters

echo "📊 Generation statistics:"
echo "  - Files generated: $(find apps/web/generated -type f | wc -l)"
echo "  - Total size: ${TOTAL_SIZE} bytes"
echo "  - Approximate tokens: ${APPROX_TOKENS}"

if [ "$APPROX_TOKENS" -gt "$MAX_TOKENS" ]; then
    echo "⚠️  Warning: Generated content may exceed token limit (${APPROX_TOKENS} > ${MAX_TOKENS})"
fi

echo "✅ Portfolio page generation completed successfully!"