#!/bin/bash

# RunPod Hub Endpoint Creation Script
# Creates a Mixtral endpoint on RunPod for burst capacity

set -euo pipefail

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
RUNPOD_API_KEY="${RUNPOD_API_KEY:-}"
RUNPOD_API_URL="${RUNPOD_API_URL:-https://api.runpod.io/v2}"
MODEL_NAME="${MODEL_NAME:-TheBloke/Mixtral-8x7B-Instruct-v0.1-GPTQ}"
GPU_TYPE="${GPU_TYPE:-NVIDIA RTX A5000}"
GPU_COUNT="${GPU_COUNT:-1}"
CONTAINER_DISK_SIZE="${CONTAINER_DISK_SIZE:-50}"
VOLUME_SIZE="${VOLUME_SIZE:-100}"
MIN_WORKERS="${MIN_WORKERS:-0}"
MAX_WORKERS="${MAX_WORKERS:-3}"

# Validate environment variables
if [ -z "$RUNPOD_API_KEY" ]; then
    echo -e "${RED}Error: RUNPOD_API_KEY environment variable is not set${NC}"
    echo "Please set your RunPod API key:"
    echo "  export RUNPOD_API_KEY=your-api-key"
    exit 1
fi

echo -e "${BLUE}Creating RunPod Mixtral Endpoint...${NC}"
echo "  Model: $MODEL_NAME"
echo "  GPU: $GPU_TYPE x $GPU_COUNT"
echo "  Workers: $MIN_WORKERS-$MAX_WORKERS"

# Function to make API calls
api_call() {
    local method=$1
    local endpoint=$2
    local data=${3:-}
    
    local args=(
        -s -w "\n%{http_code}"
        -X "$method"
        -H "Authorization: Bearer $RUNPOD_API_KEY"
        -H "Content-Type: application/json"
    )
    
    if [ -n "$data" ]; then
        args+=(-d "$data")
    fi
    
    response=$(curl "${args[@]}" "$RUNPOD_API_URL$endpoint")
    
    http_code=$(echo "$response" | tail -1)
    body=$(echo "$response" | head -n -1)
    
    if [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
        echo "$body"
        return 0
    else
        echo -e "${RED}API call failed with status $http_code${NC}" >&2
        echo "$body" >&2
        return 1
    fi
}

# Check if endpoint already exists
echo -e "${YELLOW}Checking for existing endpoints...${NC}"
existing_endpoints=$(api_call GET "/serverless/user/endpoints")

# Extract endpoint names
endpoint_name="mixtral-burst-$(date +%Y%m%d)"
existing_endpoint=$(echo "$existing_endpoints" | jq -r ".data[] | select(.name == \"$endpoint_name\") | .id" 2>/dev/null || true)

if [ -n "$existing_endpoint" ]; then
    echo -e "${YELLOW}Endpoint '$endpoint_name' already exists (ID: $existing_endpoint)${NC}"
    
    # Get endpoint details
    endpoint_details=$(api_call GET "/serverless/endpoints/$existing_endpoint")
    endpoint_url=$(echo "$endpoint_details" | jq -r '.data.inferenceURL')
    
    echo -e "${GREEN}✓ Using existing endpoint${NC}"
    echo -e "  URL: ${BLUE}$endpoint_url${NC}"
    
    # Update .env file if it exists
    if [ -f .env ]; then
        if grep -q "^RUNPOD_ENDPOINT_URL=" .env; then
            sed -i "s|^RUNPOD_ENDPOINT_URL=.*|RUNPOD_ENDPOINT_URL=$endpoint_url|" .env
        else
            echo "RUNPOD_ENDPOINT_URL=$endpoint_url" >> .env
        fi
        echo -e "${GREEN}✓ Updated .env file${NC}"
    fi
    
    exit 0
fi

# Create endpoint configuration
echo -e "${YELLOW}Creating new endpoint configuration...${NC}"

# Mixtral-optimized Docker image with vLLM
DOCKER_IMAGE="runpod/worker-vllm:0.3.1-cuda12.1.0"

# Create the endpoint
endpoint_config=$(cat <<EOF
{
  "name": "$endpoint_name",
  "dockerArgs": "python -m vllm.entrypoints.openai.api_server --model $MODEL_NAME --dtype auto --api-key \$RUNPOD_API_KEY",
  "imageName": "$DOCKER_IMAGE",
  "gpuType": "$GPU_TYPE",
  "gpuCount": $GPU_COUNT,
  "containerDiskInGb": $CONTAINER_DISK_SIZE,
  "volumeInGb": $VOLUME_SIZE,
  "volumeMountPath": "/workspace",
  "env": [
    {
      "key": "MODEL_NAME",
      "value": "$MODEL_NAME"
    },
    {
      "key": "MAX_MODEL_LEN",
      "value": "32768"
    },
    {
      "key": "GPU_MEMORY_UTILIZATION",
      "value": "0.95"
    },
    {
      "key": "TRUST_REMOTE_CODE",
      "value": "true"
    }
  ],
  "scalerType": "QUEUE_DEPTH",
  "scalerConfig": {
    "minWorkers": $MIN_WORKERS,
    "maxWorkers": $MAX_WORKERS,
    "workersPerRequest": 1,
    "workerInactivityTimeout": 300
  },
  "ports": "8000/http",
  "networkVolumeId": null
}
EOF
)

echo -e "${YELLOW}Creating endpoint...${NC}"
create_response=$(api_call POST "/serverless/endpoints" "$endpoint_config")

if [ $? -ne 0 ]; then
    echo -e "${RED}Failed to create endpoint${NC}"
    exit 1
fi

# Extract endpoint details
endpoint_id=$(echo "$create_response" | jq -r '.data.id')
endpoint_url=$(echo "$create_response" | jq -r '.data.inferenceURL')

echo -e "${GREEN}✓ Endpoint created successfully!${NC}"
echo -e "  ID: ${BLUE}$endpoint_id${NC}"
echo -e "  URL: ${BLUE}$endpoint_url${NC}"
echo -e "  Name: $endpoint_name"

# Wait for endpoint to be ready
echo -e "\n${YELLOW}Waiting for endpoint to be ready...${NC}"

max_attempts=30
attempt=0
while [ $attempt -lt $max_attempts ]; do
    endpoint_status=$(api_call GET "/serverless/endpoints/$endpoint_id")
    status=$(echo "$endpoint_status" | jq -r '.data.status' 2>/dev/null || echo "unknown")
    
    if [ "$status" = "READY" ]; then
        echo -e "${GREEN}✓ Endpoint is ready!${NC}"
        break
    elif [ "$status" = "FAILED" ]; then
        echo -e "${RED}✗ Endpoint failed to start${NC}"
        exit 1
    fi
    
    echo -ne "\r  Status: $status (attempt $((attempt + 1))/$max_attempts)"
    sleep 10
    ((attempt++))
done

if [ $attempt -eq $max_attempts ]; then
    echo -e "\n${RED}Timeout waiting for endpoint to be ready${NC}"
    exit 1
fi

# Test the endpoint
echo -e "\n${YELLOW}Testing endpoint...${NC}"

test_payload=$(cat <<EOF
{
  "model": "$MODEL_NAME",
  "messages": [
    {"role": "system", "content": "You are a helpful assistant."},
    {"role": "user", "content": "Say 'Hello from Mixtral on RunPod!' and nothing else."}
  ],
  "temperature": 0.7,
  "max_tokens": 50
}
EOF
)

# Wait a bit more for the model to load
sleep 30

test_response=$(curl -s -X POST "$endpoint_url/v1/chat/completions" \
    -H "Authorization: Bearer $RUNPOD_API_KEY" \
    -H "Content-Type: application/json" \
    -d "$test_payload" || true)

if echo "$test_response" | jq -e '.choices[0].message.content' >/dev/null 2>&1; then
    response_text=$(echo "$test_response" | jq -r '.choices[0].message.content')
    echo -e "${GREEN}✓ Endpoint test successful!${NC}"
    echo -e "  Response: $response_text"
else
    echo -e "${YELLOW}⚠ Endpoint may still be loading the model${NC}"
    echo -e "  Response: $test_response"
fi

# Update .env file
if [ -f .env ]; then
    echo -e "\n${YELLOW}Updating .env file...${NC}"
    
    # Update or add RUNPOD_ENDPOINT_URL
    if grep -q "^RUNPOD_ENDPOINT_URL=" .env; then
        sed -i "s|^RUNPOD_ENDPOINT_URL=.*|RUNPOD_ENDPOINT_URL=$endpoint_url|" .env
    else
        echo "RUNPOD_ENDPOINT_URL=$endpoint_url" >> .env
    fi
    
    # Update or add RUNPOD_ENDPOINT_ID
    if grep -q "^RUNPOD_ENDPOINT_ID=" .env; then
        sed -i "s|^RUNPOD_ENDPOINT_ID=.*|RUNPOD_ENDPOINT_ID=$endpoint_id|" .env
    else
        echo "RUNPOD_ENDPOINT_ID=$endpoint_id" >> .env
    fi
    
    echo -e "${GREEN}✓ Updated .env file${NC}"
fi

# Create endpoint info file
info_file="runpod-endpoint-info.json"
cat > "$info_file" <<EOF
{
  "endpoint_id": "$endpoint_id",
  "endpoint_name": "$endpoint_name",
  "endpoint_url": "$endpoint_url",
  "model": "$MODEL_NAME",
  "gpu_type": "$GPU_TYPE",
  "gpu_count": $GPU_COUNT,
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "configuration": {
    "min_workers": $MIN_WORKERS,
    "max_workers": $MAX_WORKERS,
    "container_disk_gb": $CONTAINER_DISK_SIZE,
    "volume_gb": $VOLUME_SIZE
  }
}
EOF

echo -e "\n${GREEN}✓ RunPod endpoint created successfully!${NC}"
echo -e "\n${BLUE}Endpoint Details:${NC}"
echo -e "  URL: $endpoint_url"
echo -e "  ID: $endpoint_id"
echo -e "  Info saved to: $info_file"
echo -e "\n${YELLOW}To use this endpoint:${NC}"
echo -e "  1. Set RUNPOD_ENDPOINT_URL=$endpoint_url"
echo -e "  2. Set RUNPOD_API_KEY=$RUNPOD_API_KEY"
echo -e "  3. Configure your router to use 'runpod' provider"
echo -e "\n${YELLOW}To delete this endpoint:${NC}"
echo -e "  curl -X DELETE '$RUNPOD_API_URL/serverless/endpoints/$endpoint_id' \\"
echo -e "    -H 'Authorization: Bearer \$RUNPOD_API_KEY'"