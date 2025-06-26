#!/bin/bash

# Install GitHub CLI on Ubuntu/Debian
echo "Installing GitHub CLI..."

# Add GitHub CLI repository
echo "Adding GitHub CLI repository..."
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null

# Update package list
echo "Updating package list..."
sudo apt update

# Install gh
echo "Installing gh..."
sudo apt install -y gh

# Verify installation
if command -v gh &> /dev/null; then
    echo "GitHub CLI installed successfully!"
    gh --version
else
    echo "Installation failed. Please check the output above for errors."
    exit 1
fi

echo ""
echo "Next step: Authenticate with GitHub"
echo "Run: gh auth login"
echo "Choose:"
echo "  - GitHub.com"
echo "  - HTTPS"
echo "  - Authenticate with a web browser (or personal access token)"