#!/bin/bash

# Load Test Script for Router Cost-Based Switching
# Demonstrates traffic shift from OpenRouter to RunPod when cost threshold is exceeded

set -euo pipefail

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
API_URL="${API_URL:-http://localhost:3000/api/chat}"
CONCURRENT_REQUESTS="${CONCURRENT_REQUESTS:-10}"
TOTAL_REQUESTS="${TOTAL_REQUESTS:-100}"
REQUEST_DELAY="${REQUEST_DELAY:-0.1}"

# Validate environment
if [ -z "${OPENROUTER_API_KEY:-}" ]; then
    echo -e "${RED}Error: OPENROUTER_API_KEY is not set${NC}"
    exit 1
fi

echo -e "${BLUE}Router Load Test - Cost-Based Switching Demo${NC}"
echo -e "  API URL: $API_URL"
echo -e "  Total Requests: $TOTAL_REQUESTS"
echo -e "  Concurrent: $CONCURRENT_REQUESTS"
echo -e "  Delay: ${REQUEST_DELAY}s"
echo

# Create test payload
create_payload() {
    local index=$1
    cat <<EOF
{
  "messages": [
    {
      "role": "system",
      "content": "You are a helpful assistant. Respond concisely."
    },
    {
      "role": "user", 
      "content": "Generate a creative story about the number $index in exactly 50 words. Be unique and imaginative."
    }
  ],
  "temperature": 0.8,
  "max_tokens": 100
}
EOF
}

# Track metrics
declare -A provider_counts
provider_counts["openrouter"]=0
provider_counts["runpod"]=0
declare -A provider_costs
provider_costs["openrouter"]=0
provider_costs["runpod"]=0

# Results file
RESULTS_FILE="load-test-results-$(date +%Y%m%d-%H%M%S).json"
echo "[]" > "$RESULTS_FILE"

# Function to make request and track metrics
make_request() {
    local index=$1
    local start_time=$(date +%s.%N)
    
    local response=$(curl -s -X POST "$API_URL" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $OPENROUTER_API_KEY" \
        -d "$(create_payload $index)" || echo '{"error": "Request failed"}')
    
    local end_time=$(date +%s.%N)
    local duration=$(echo "$end_time - $start_time" | bc)
    
    # Extract model/provider info
    local model=$(echo "$response" | jq -r '.model // "unknown"' 2>/dev/null || echo "unknown")
    local provider="openrouter"
    if [[ "$model" == *"runpod"* ]] || [[ "$model" == *"Mixtral"* ]]; then
        provider="runpod"
    fi
    
    # Extract usage info
    local prompt_tokens=$(echo "$response" | jq -r '.usage.prompt_tokens // 0' 2>/dev/null || echo "0")
    local completion_tokens=$(echo "$response" | jq -r '.usage.completion_tokens // 0' 2>/dev/null || echo "0")
    
    # Calculate approximate cost
    local cost=0
    if [ "$provider" == "openrouter" ]; then
        # Assuming GPT-4 pricing: $5/1M input, $15/1M output
        cost=$(echo "scale=6; ($prompt_tokens * 5 + $completion_tokens * 15) / 1000000" | bc)
    else
        # RunPod Mixtral: $0.3/1M for both
        cost=$(echo "scale=6; ($prompt_tokens + $completion_tokens) * 0.3 / 1000000" | bc)
    fi
    
    # Update counters
    ((provider_counts[$provider]++))
    provider_costs[$provider]=$(echo "${provider_costs[$provider]} + $cost" | bc)
    
    # Save result
    local result=$(jq -n \
        --arg idx "$index" \
        --arg provider "$provider" \
        --arg model "$model" \
        --arg duration "$duration" \
        --arg cost "$cost" \
        --arg prompt_tokens "$prompt_tokens" \
        --arg completion_tokens "$completion_tokens" \
        --arg timestamp "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
        '{
            index: $idx | tonumber,
            provider: $provider,
            model: $model,
            duration_seconds: $duration | tonumber,
            cost_usd: $cost | tonumber,
            tokens: {
                prompt: $prompt_tokens | tonumber,
                completion: $completion_tokens | tonumber
            },
            timestamp: $timestamp
        }')
    
    # Append to results file
    jq ". += [$result]" "$RESULTS_FILE" > "${RESULTS_FILE}.tmp" && mv "${RESULTS_FILE}.tmp" "$RESULTS_FILE"
    
    # Display progress
    local total_cost=$(echo "${provider_costs[openrouter]} + ${provider_costs[runpod]}" | bc)
    printf "\r[%3d/%3d] Provider: %-10s Model: %-30s Cost: $%.6f Total: $%.6f" \
        "$index" "$TOTAL_REQUESTS" "$provider" "${model:0:30}" "$cost" "$total_cost"
}

# Run load test
echo -e "${YELLOW}Starting load test...${NC}"
echo

# Process requests with controlled concurrency
for ((i=1; i<=TOTAL_REQUESTS; i++)); do
    # Control concurrency
    while [ $(jobs -r | wc -l) -ge $CONCURRENT_REQUESTS ]; do
        sleep 0.1
    done
    
    # Launch request in background
    make_request $i &
    
    # Small delay between requests
    sleep $REQUEST_DELAY
done

# Wait for all requests to complete
echo -e "\n${YELLOW}Waiting for remaining requests...${NC}"
wait

# Calculate final metrics
echo -e "\n\n${GREEN}Load Test Complete!${NC}"
echo -e "\n${BLUE}Results Summary:${NC}"
echo -e "  Total Requests: $TOTAL_REQUESTS"
echo -e "  OpenRouter Requests: ${provider_counts[openrouter]}"
echo -e "  RunPod Requests: ${provider_counts[runpod]}"
echo -e "  OpenRouter Cost: \$$(printf "%.6f" ${provider_costs[openrouter]})"
echo -e "  RunPod Cost: \$$(printf "%.6f" ${provider_costs[runpod]})"
echo -e "  Total Cost: \$$(echo "${provider_costs[openrouter]} + ${provider_costs[runpod]}" | bc)"

# Analyze traffic shift
if [ "${provider_counts[runpod]}" -gt 0 ]; then
    echo -e "\n${GREEN}✓ Cost-based traffic shift detected!${NC}"
    
    # Find when the shift occurred
    first_runpod=$(jq '[.[] | select(.provider == "runpod")] | first | .index' "$RESULTS_FILE")
    echo -e "  First RunPod request: #$first_runpod"
    
    # Calculate cost rate at shift point
    shift_point_data=$(jq --arg idx "$first_runpod" '.[] | select(.index == ($idx | tonumber))' "$RESULTS_FILE")
    shift_timestamp=$(echo "$shift_point_data" | jq -r '.timestamp')
    cumulative_cost_at_shift=$(jq --arg idx "$first_runpod" '[.[] | select(.index < ($idx | tonumber)) | .cost_usd] | add' "$RESULTS_FILE")
    
    echo -e "  Cumulative cost at shift: \$$(printf "%.6f" $cumulative_cost_at_shift)"
    echo -e "  Shift timestamp: $shift_timestamp"
else
    echo -e "\n${YELLOW}No traffic shift detected. Cost threshold may not have been reached.${NC}"
fi

# Generate visualization data
echo -e "\n${YELLOW}Generating visualization data...${NC}"

# Create CSV for analysis
CSV_FILE="load-test-results-$(date +%Y%m%d-%H%M%S).csv"
echo "index,provider,model,duration_seconds,cost_usd,prompt_tokens,completion_tokens,timestamp" > "$CSV_FILE"
jq -r '.[] | [.index, .provider, .model, .duration_seconds, .cost_usd, .tokens.prompt, .tokens.completion, .timestamp] | @csv' "$RESULTS_FILE" >> "$CSV_FILE"

echo -e "${GREEN}✓ Results saved to:${NC}"
echo -e "  JSON: $RESULTS_FILE"
echo -e "  CSV: $CSV_FILE"

# Display cost rate over time
echo -e "\n${BLUE}Cost Rate Analysis:${NC}"
jq -r '
    . as $data |
    [range(10; length; 10)] |
    map(. as $idx |
        $data[0:$idx] |
        {
            request: $idx,
            total_cost: ([.[] | .cost_usd] | add),
            openrouter_pct: (([.[] | select(.provider == "openrouter")] | length) / $idx * 100),
            runpod_pct: (([.[] | select(.provider == "runpod")] | length) / $idx * 100)
        }
    ) |
    .[] |
    "Request \(.request): $\(.total_cost | tostring | .[0:8]) (\(.openrouter_pct | floor)% OpenRouter, \(.runpod_pct | floor)% RunPod)"
' "$RESULTS_FILE"

echo -e "\n${GREEN}Load test complete! Check the results files for detailed analysis.${NC}"