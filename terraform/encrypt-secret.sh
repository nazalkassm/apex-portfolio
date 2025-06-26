#!/bin/bash

# Helper script to encrypt secrets for GitHub Actions

set -e

echo "GitHub Actions Secret Encryptor"
echo "==============================="
echo ""

# Check if gh is installed
if ! command -v gh &> /dev/null; then
    echo "Error: GitHub CLI (gh) is not installed"
    exit 1
fi

# Get repository info
REPO="nazalkassm/apex-portfolio"

echo "Fetching public key for repository: $REPO"
gh api "/repos/$REPO/actions/secrets/public-key" > public-key.json

KEY_ID=$(jq -r .key_id public-key.json)
PUBLIC_KEY=$(jq -r .key public-key.json)

echo "Key ID: $KEY_ID"
echo ""

# Function to encrypt a secret using Python
encrypt_secret() {
    local secret_value="$1"
    
    python3 -c "
import base64
from nacl import encoding, public

def encrypt(public_key: str, secret_value: str) -> str:
    public_key = public.PublicKey(public_key.encode('utf-8'), encoding.Base64Encoder())
    sealed_box = public.SealedBox(public_key)
    encrypted = sealed_box.encrypt(secret_value.encode('utf-8'))
    return base64.b64encode(encrypted).decode('utf-8')

public_key = '$PUBLIC_KEY'
secret_value = '$secret_value'
print(encrypt(public_key, secret_value))
"
}

# Check if PyNaCl is installed
if ! python3 -c "import nacl" 2>/dev/null; then
    echo "Installing PyNaCl..."
    pip3 install PyNaCl
fi

# Menu for encrypting secrets
while true; do
    echo ""
    echo "What would you like to encrypt?"
    echo "1. VERCEL_TOKEN"
    echo "2. OPENROUTER_API_KEY"
    echo "3. SUPABASE_SERVICE_KEY"
    echo "4. Custom secret"
    echo "5. Exit"
    echo ""
    read -p "Select option (1-5): " choice
    
    case $choice in
        1)
            read -s -p "Enter VERCEL_TOKEN: " secret
            echo ""
            encrypted=$(encrypt_secret "$secret")
            echo ""
            echo "Encrypted VERCEL_TOKEN:"
            echo "$encrypted"
            echo ""
            echo "Add to terraform.tfvars:"
            echo "vercel_token_encrypted = \"$encrypted\""
            ;;
        2)
            read -s -p "Enter OPENROUTER_API_KEY: " secret
            echo ""
            encrypted=$(encrypt_secret "$secret")
            echo ""
            echo "Encrypted OPENROUTER_API_KEY:"
            echo "$encrypted"
            echo ""
            echo "Add to terraform.tfvars:"
            echo "openrouter_api_key_encrypted = \"$encrypted\""
            ;;
        3)
            read -s -p "Enter SUPABASE_SERVICE_KEY: " secret
            echo ""
            encrypted=$(encrypt_secret "$secret")
            echo ""
            echo "Encrypted SUPABASE_SERVICE_KEY:"
            echo "$encrypted"
            echo ""
            echo "Add to terraform.tfvars:"
            echo "supabase_service_key_encrypted = \"$encrypted\""
            ;;
        4)
            read -p "Enter secret name: " name
            read -s -p "Enter secret value: " secret
            echo ""
            encrypted=$(encrypt_secret "$secret")
            echo ""
            echo "Encrypted $name:"
            echo "$encrypted"
            ;;
        5)
            echo "Cleaning up..."
            rm -f public-key.json
            echo "Done!"
            exit 0
            ;;
        *)
            echo "Invalid option"
            ;;
    esac
done