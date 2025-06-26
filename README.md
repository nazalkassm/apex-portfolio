# Apex Portfolio

A modern portfolio website showcasing projects and skills.

## Bootstrapping

This repository includes automation scripts for setting up GitHub environments. These scripts are useful for:
- Creating new environments (staging, production)
- Setting up forks with proper configuration
- Ensuring consistent repository settings across environments

### Available Scripts

1. **`scripts/setup-github-repo.sh`** - Main repository setup
   ```bash
   ./scripts/setup-github-repo.sh [org_name] [repo_name]
   ```
   - Creates private repository
   - Configures branch protection on `main`
   - Sets up repository settings and labels
   - Initializes with README and .gitignore

2. **`scripts/setup-github-advanced.sh`** - Advanced configuration
   ```bash
   ./scripts/setup-github-advanced.sh [org_name] [repo_name]
   ```
   - Configures teams (for organizations)
   - Creates PR and issue templates
   - Sets up CODEOWNERS file
   - Adds CI/CD workflows

3. **`scripts/github-utils.sh`** - Interactive management utilities
   ```bash
   ./scripts/github-utils.sh
   ```
   - Manage collaborators
   - Create releases and branches
   - Configure webhooks
   - Backup repository

### Quick Start

To bootstrap a new environment:

```bash
# Clone this repository
git clone https://github.com/nazalkassm/apex-portfolio.git
cd apex-portfolio

# Run setup scripts
./scripts/setup-github-repo.sh myorg myrepo
./scripts/setup-github-advanced.sh myorg myrepo
```

## Project Structure

```
apex-portfolio/
├── README.md
├── .gitignore
├── scripts/
│   ├── setup-github-repo.sh
│   ├── setup-github-advanced.sh
│   └── github-utils.sh
└── ...
```

## Development

[Add development instructions here]

## Contributing

Please read our contributing guidelines before submitting pull requests.

## License

[Add license information here]