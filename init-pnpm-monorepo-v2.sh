#!/bin/bash

# Initialize pnpm monorepo with Next.js app and shared packages
# Exit on any error
set -e

# Color codes for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}🚀 Initializing pnpm monorepo...${NC}"

# Check if pnpm is installed
if ! command -v pnpm &> /dev/null; then
    echo -e "${YELLOW}pnpm not found. Installing pnpm...${NC}"
    npm install -g pnpm
fi

# Clean up any previous attempts
echo -e "${GREEN}Cleaning up...${NC}"
rm -rf apps packages pnpm-workspace.yaml package.json .gitignore .prettierrc turbo.json .nvmrc node_modules

# Initialize root package.json
echo -e "${GREEN}Creating root package.json...${NC}"
cat > package.json << 'EOF'
{
  "name": "apex-portfolio",
  "private": true,
  "version": "1.0.0",
  "description": "Apex Portfolio Monorepo",
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "lint": "turbo lint",
    "type-check": "turbo type-check",
    "clean": "turbo clean && rm -rf node_modules",
    "test": "turbo test",
    "format": "prettier --write \"**/*.{js,jsx,ts,tsx,json,css,md}\""
  },
  "devDependencies": {
    "@changesets/cli": "^2.27.1",
    "eslint": "^8.57.0",
    "prettier": "^3.2.5",
    "turbo": "^1.13.3",
    "typescript": "^5.4.5"
  },
  "engines": {
    "node": ">=18.0.0",
    "pnpm": ">=8.0.0"
  },
  "packageManager": "pnpm@8.15.6"
}
EOF

# Create pnpm-workspace.yaml
echo -e "${GREEN}Creating pnpm-workspace.yaml...${NC}"
cat > pnpm-workspace.yaml << 'EOF'
packages:
  - "apps/*"
  - "packages/*"
EOF

# Create .gitignore
echo -e "${GREEN}Creating .gitignore...${NC}"
cat > .gitignore << 'EOF'
# Dependencies
node_modules
.pnpm-store

# Build outputs
dist
build
.next
out
.turbo

# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
lerna-debug.log*

# Environment variables
.env
.env.local
.env.*.local
*.env

# IDE
.vscode/*
!.vscode/extensions.json
.idea
*.swp
*.swo
.DS_Store

# Testing
coverage
.nyc_output

# Misc
*.tsbuildinfo
.vercel
.changeset
EOF

# Create .prettierrc
echo -e "${GREEN}Creating prettier config...${NC}"
cat > .prettierrc << 'EOF'
{
  "semi": true,
  "trailingComma": "es5",
  "singleQuote": true,
  "printWidth": 100,
  "tabWidth": 2,
  "useTabs": false,
  "bracketSpacing": true,
  "arrowParens": "always",
  "endOfLine": "lf"
}
EOF

# Create turbo.json
echo -e "${GREEN}Creating turbo.json...${NC}"
cat > turbo.json << 'EOF'
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": ["**/.env.*local"],
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {
      "dependsOn": ["^build"]
    },
    "type-check": {
      "dependsOn": ["^build"]
    },
    "test": {
      "dependsOn": ["build"]
    },
    "clean": {
      "cache": false
    }
  }
}
EOF

# Create directory structure
echo -e "${GREEN}Creating directory structure...${NC}"
mkdir -p apps/web/{app,public}
mkdir -p packages/ui/src
mkdir -p packages/config/{typescript,eslint}
mkdir -p packages/schemas/src

# Create packages/config
echo -e "${GREEN}Setting up packages/config...${NC}"
cat > packages/config/package.json << 'EOF'
{
  "name": "@apex-portfolio/config",
  "version": "0.0.0",
  "private": true,
  "main": "index.js",
  "files": [
    "eslint",
    "typescript"
  ]
}
EOF

# Create base TypeScript config
cat > packages/config/typescript/base.json << 'EOF'
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "allowSyntheticDefaultImports": true,
    "forceConsistentCasingInFileNames": true,
    "incremental": true,
    "declaration": true,
    "declarationMap": true,
    "inlineSources": false,
    "preserveWatchOutput": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "allowUnreachableCode": false,
    "exactOptionalPropertyTypes": true
  },
  "exclude": ["node_modules", "dist", "build", ".turbo"]
}
EOF

# Create Next.js TypeScript config
cat > packages/config/typescript/nextjs.json << 'EOF'
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "extends": "./base.json",
  "compilerOptions": {
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "jsx": "preserve",
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "noEmit": true,
    "incremental": true,
    "plugins": [
      {
        "name": "next"
      }
    ],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
EOF

# Create React Library TypeScript config
cat > packages/config/typescript/react-library.json << 'EOF'
{
  "$schema": "https://json.schemastore.org/tsconfig",
  "extends": "./base.json",
  "compilerOptions": {
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "module": "ESNext",
    "target": "ES2022",
    "outDir": "dist",
    "rootDir": "src"
  }
}
EOF

# Create ESLint configs
cat > packages/config/eslint/base.js << 'EOF'
module.exports = {
  parser: '@typescript-eslint/parser',
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:prettier/recommended',
  ],
  plugins: ['@typescript-eslint', 'import'],
  rules: {
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    'import/order': [
      'error',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        'newlines-between': 'always',
        alphabetize: { order: 'asc', caseInsensitive: true },
      },
    ],
  },
  env: {
    node: true,
    es2022: true,
  },
};
EOF

cat > packages/config/eslint/next.js << 'EOF'
module.exports = {
  extends: [
    './base.js',
    'next/core-web-vitals',
    'plugin:@next/next/recommended',
  ],
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react/prop-types': 'off',
  },
};
EOF

cat > packages/config/eslint/react.js << 'EOF'
module.exports = {
  extends: [
    './base.js',
    'plugin:react/recommended',
    'plugin:react-hooks/recommended',
  ],
  settings: {
    react: {
      version: 'detect',
    },
  },
  rules: {
    'react/react-in-jsx-scope': 'off',
    'react/prop-types': 'off',
  },
};
EOF

# Create packages/ui
echo -e "${GREEN}Setting up packages/ui...${NC}"
cat > packages/ui/package.json << 'EOF'
{
  "name": "@apex-portfolio/ui",
  "version": "0.0.0",
  "private": true,
  "main": "./dist/index.js",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch",
    "lint": "eslint . --ext .ts,.tsx",
    "type-check": "tsc --noEmit",
    "clean": "rm -rf dist .turbo node_modules"
  },
  "dependencies": {
    "react": "^18.2.0"
  },
  "devDependencies": {
    "@apex-portfolio/config": "workspace:*",
    "@types/react": "^18.2.79",
    "@types/react-dom": "^18.2.25",
    "eslint": "^8.57.0",
    "react-dom": "^18.2.0",
    "tsup": "^8.0.2",
    "typescript": "^5.4.5"
  },
  "peerDependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  }
}
EOF

# Create UI component
cat > packages/ui/src/Button.tsx << 'EOF'
import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-medium rounded-md transition-colors';
  
  const variantStyles = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700',
    secondary: 'bg-gray-600 text-white hover:bg-gray-700',
    outline: 'border border-gray-300 bg-transparent hover:bg-gray-50',
  };

  const sizeStyles = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  return (
    <button
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
EOF

cat > packages/ui/src/index.ts << 'EOF'
export { Button } from './Button';
export type { ButtonProps } from './Button';
EOF

# Create UI TypeScript config
cat > packages/ui/tsconfig.json << 'EOF'
{
  "extends": "@apex-portfolio/config/typescript/react-library.json",
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
EOF

# Create UI ESLint config
cat > packages/ui/.eslintrc.js << 'EOF'
module.exports = {
  root: true,
  extends: ['@apex-portfolio/config/eslint/react'],
};
EOF

# Create tsup config for UI
cat > packages/ui/tsup.config.ts << 'EOF'
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  external: ['react', 'react-dom'],
  sourcemap: true,
});
EOF

# Create packages/schemas
echo -e "${GREEN}Setting up packages/schemas...${NC}"
cat > packages/schemas/package.json << 'EOF'
{
  "name": "@apex-portfolio/schemas",
  "version": "0.0.0",
  "private": true,
  "main": "./dist/index.js",
  "module": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "dev": "tsup --watch",
    "lint": "eslint . --ext .ts",
    "type-check": "tsc --noEmit",
    "clean": "rm -rf dist .turbo node_modules"
  },
  "dependencies": {
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@apex-portfolio/config": "workspace:*",
    "eslint": "^8.57.0",
    "tsup": "^8.0.2",
    "typescript": "^5.4.5"
  }
}
EOF

# Create example schema
cat > packages/schemas/src/user.ts << 'EOF'
import { z } from 'zod';

export const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type User = z.infer<typeof UserSchema>;

export const CreateUserSchema = UserSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type CreateUser = z.infer<typeof CreateUserSchema>;
EOF

cat > packages/schemas/src/index.ts << 'EOF'
export * from './user';
EOF

# Create schemas TypeScript config
cat > packages/schemas/tsconfig.json << 'EOF'
{
  "extends": "@apex-portfolio/config/typescript/base.json",
  "include": ["src"],
  "exclude": ["node_modules", "dist"],
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  }
}
EOF

# Create schemas ESLint config
cat > packages/schemas/.eslintrc.js << 'EOF'
module.exports = {
  root: true,
  extends: ['@apex-portfolio/config/eslint/base'],
};
EOF

# Create tsup config for schemas
cat > packages/schemas/tsup.config.ts << 'EOF'
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  sourcemap: true,
});
EOF

# Create Next.js app manually
echo -e "${GREEN}Setting up apps/web (Next.js)...${NC}"

# Create Next.js package.json
cat > apps/web/package.json << 'EOF'
{
  "name": "@apex-portfolio/web",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "type-check": "tsc --noEmit",
    "clean": "rm -rf .next .turbo node_modules"
  },
  "dependencies": {
    "@apex-portfolio/ui": "workspace:*",
    "@apex-portfolio/schemas": "workspace:*",
    "next": "14.2.3",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "@apex-portfolio/config": "workspace:*",
    "@types/node": "^20.12.12",
    "@types/react": "^18.2.79",
    "@types/react-dom": "^18.2.25",
    "eslint": "^8.57.0",
    "eslint-config-next": "14.2.3",
    "postcss": "^8.4.38",
    "tailwindcss": "^3.4.3",
    "typescript": "^5.4.5",
    "autoprefixer": "^10.4.19"
  }
}
EOF

# Create Next.js TypeScript config
cat > apps/web/tsconfig.json << 'EOF'
{
  "extends": "@apex-portfolio/config/typescript/nextjs.json",
  "compilerOptions": {
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
EOF

# Create Next.js ESLint config
cat > apps/web/.eslintrc.js << 'EOF'
module.exports = {
  root: true,
  extends: ['@apex-portfolio/config/eslint/next'],
};
EOF

# Create next.config.js
cat > apps/web/next.config.js << 'EOF'
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@apex-portfolio/ui'],
}

module.exports = nextConfig
EOF

# Create tailwind config
cat > apps/web/tailwind.config.ts << 'EOF'
import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':
          'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
    },
  },
  plugins: [],
}
export default config
EOF

# Create PostCSS config
cat > apps/web/postcss.config.js << 'EOF'
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
EOF

# Create global CSS
cat > apps/web/app/globals.css << 'EOF'
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --foreground-rgb: 0, 0, 0;
  --background-start-rgb: 214, 219, 220;
  --background-end-rgb: 255, 255, 255;
}

@media (prefers-color-scheme: dark) {
  :root {
    --foreground-rgb: 255, 255, 255;
    --background-start-rgb: 0, 0, 0;
    --background-end-rgb: 0, 0, 0;
  }
}

body {
  color: rgb(var(--foreground-rgb));
  background: linear-gradient(
      to bottom,
      transparent,
      rgb(var(--background-end-rgb))
    )
    rgb(var(--background-start-rgb));
}
EOF

# Create layout
cat > apps/web/app/layout.tsx << 'EOF'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Apex Portfolio',
  description: 'A modern monorepo setup with pnpm, Next.js, and TypeScript',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  )
}
EOF

# Create main page
cat > apps/web/app/page.tsx << 'EOF'
import { Button } from '@apex-portfolio/ui';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-8">
          Welcome to Apex Portfolio
        </h1>
        <p className="text-xl text-gray-600 mb-8">
          A modern monorepo setup with pnpm, Next.js, and TypeScript
        </p>
        <div className="flex gap-4 justify-center">
          <Button variant="primary" size="lg">
            Get Started
          </Button>
          <Button variant="outline" size="lg">
            Learn More
          </Button>
        </div>
      </div>
    </main>
  );
}
EOF

# Create public folder with favicon
mkdir -p apps/web/public
touch apps/web/public/.gitkeep

# Install dependencies
echo -e "${GREEN}Installing dependencies...${NC}"
pnpm install

# Create .nvmrc
echo "18.19.0" > .nvmrc

# Create README for the monorepo
cat > README.md << 'EOF'
# Apex Portfolio Monorepo

A modern monorepo setup using pnpm workspaces, TypeScript, and Next.js.

## Structure

```
.
├── apps/
│   └── web/          # Next.js application
├── packages/
│   ├── ui/           # Shared React components
│   ├── config/       # Shared configuration (ESLint, TypeScript)
│   └── schemas/      # Shared data schemas (Zod)
└── pnpm-workspace.yaml
```

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm 8+

### Installation

```bash
pnpm install
```

### Development

```bash
# Run all apps in development mode
pnpm dev

# Run specific workspace
pnpm --filter @apex-portfolio/web dev

# Build all packages
pnpm build

# Run linting
pnpm lint

# Type checking
pnpm type-check
```

### Adding Dependencies

```bash
# Add to root
pnpm add -D <package>

# Add to specific workspace
pnpm --filter @apex-portfolio/web add <package>

# Add workspace dependency
pnpm --filter @apex-portfolio/web add @apex-portfolio/ui@workspace:*
```

## Workspaces

### Apps

- **web**: Next.js application with App Router and Tailwind CSS

### Packages

- **ui**: Shared React component library
- **config**: Shared ESLint and TypeScript configurations
- **schemas**: Shared Zod schemas for data validation

## Scripts

- `dev`: Run all apps in development mode
- `build`: Build all packages
- `lint`: Run ESLint across all packages
- `type-check`: Run TypeScript type checking
- `clean`: Clean all build artifacts and node_modules
- `test`: Run tests (when configured)
- `format`: Format code with Prettier

## Technologies

- **pnpm**: Fast, disk space efficient package manager
- **TypeScript**: Type safety across the monorepo
- **Turbo**: High-performance build system
- **Next.js**: React framework for the web app
- **Tailwind CSS**: Utility-first CSS framework
- **Zod**: TypeScript-first schema validation
- **ESLint & Prettier**: Code quality and formatting
EOF

# Initialize git and create initial commit
echo -e "${GREEN}Initializing git repository...${NC}"
git add .
git commit -m "feat: initialize pnpm monorepo with Next.js app and shared packages

- Set up pnpm workspace configuration
- Add apps/web with Next.js 14 and App Router
- Add packages/ui with shared React components
- Add packages/config with shared TypeScript and ESLint configs
- Add packages/schemas with Zod validation schemas
- Configure Turbo for build orchestration
- Set up development tooling (Prettier, ESLint, TypeScript)"

echo -e "${BLUE}✅ Monorepo initialization complete!${NC}"
echo ""
echo "Next steps:"
echo "  1. Run 'pnpm dev' to start the development server"
echo "  2. Open http://localhost:3000 to see your app"
echo "  3. Start building your components in packages/ui"
echo "  4. Add your schemas in packages/schemas"