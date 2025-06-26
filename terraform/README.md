# Terraform Configuration for Apex Portfolio

This Terraform configuration manages the infrastructure and secrets for the Apex Portfolio project.

## What it manages

- GitHub repository settings
- GitHub Actions secrets
- Vercel project configuration (read-only)
- Optional: Remote state in S3

## Prerequisites

1. **Required Tools:**
   - Terraform >= 1.0
   - GitHub CLI (`gh`)
   - Access to GitHub, Vercel APIs

2. **Required Environment Variables:**
   ```bash
   export GITHUB_TOKEN="your-github-personal-access-token"
   export VERCEL_API_TOKEN="your-vercel-api-token"
   ```

3. **Required Permissions:**
   - GitHub: repo, admin:repo_hook, workflow
   - Vercel: Read access to projects

## Setup Instructions

### 1. Prepare Secrets

Since GitHub Actions secrets must be encrypted, you need to encrypt your sensitive values:

```bash
# Get the repository's public key
gh api /repos/nazalkassm/apex-portfolio/actions/secrets/public-key > public-key.json

# Extract the key_id and key
KEY_ID=$(jq -r .key_id public-key.json)
PUBLIC_KEY=$(jq -r .key public-key.json)
```

Then use a tool to encrypt your secrets:
- [gh-secrets](https://github.com/jefflinse/gh-secrets)
- Or use the GitHub API directly with sodium encryption

### 2. Create terraform.tfvars

```bash
cp terraform.tfvars.example terraform.tfvars
```

Edit `terraform.tfvars` and add your encrypted values:
```hcl
vercel_token_encrypted         = "encrypted-value-here"
openrouter_api_key_encrypted   = "encrypted-value-here"
supabase_service_key_encrypted = "encrypted-value-here"
supabase_url                   = "https://your-project.supabase.co"
```

### 3. Initialize and Apply

```bash
# Initialize Terraform
terraform init

# Review the plan
terraform plan

# Apply the configuration
terraform apply
```

## Remote State (Optional)

To use remote state in S3:

1. Create S3 bucket and DynamoDB table:
   ```bash
   aws s3api create-bucket --bucket terraform-state-github-actions
   aws dynamodb create-table \
     --table-name terraform-state-lock \
     --attribute-definitions AttributeName=LockID,AttributeType=S \
     --key-schema AttributeName=LockID,KeyType=HASH \
     --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5
   ```

2. Uncomment the backend configuration in `main.tf`

3. Migrate state:
   ```bash
   terraform init -migrate-state
   ```

## Outputs

After applying, Terraform will output:
- GitHub repository details
- Vercel project information
- Status of configured secrets
- Next steps for your setup

## Security Notes

- Never commit `terraform.tfvars` or any file containing sensitive values
- Always use encrypted values for GitHub Actions secrets
- Store Terraform state securely (use remote backend in production)
- Rotate API tokens regularly

## Troubleshooting

1. **"Error: Invalid encrypted value"**
   - Ensure you're using the correct public key for encryption
   - Check that the encrypted value is base64 encoded

2. **"Error: Insufficient permissions"**
   - Verify your GitHub token has the required scopes
   - Check Vercel API token permissions

3. **"Error: Resource already exists"**
   - This configuration manages existing resources
   - Use `terraform import` if needed