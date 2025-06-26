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
