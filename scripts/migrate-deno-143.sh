#!/bin/bash

# migrate-deno-143.sh - Migrate Supabase Edge Functions to Deno 1.43
# This script updates Edge Functions configuration for Deno 1.43 compatibility

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
FUNCTIONS_DIR="supabase/functions"
DENO_VERSION="1.43.0"
DRY_RUN="${DRY_RUN:-false}"

echo -e "${BLUE}=== Supabase Edge Functions Deno 1.43 Migration ===${NC}"
echo -e "Target Deno Version: ${DENO_VERSION}"
echo -e "Dry Run Mode: ${DRY_RUN}"
echo

# Check if we're in a Supabase project
check_supabase_project() {
    echo -e "${YELLOW}Checking Supabase project...${NC}"
    if [ ! -f "supabase/config.toml" ]; then
        echo -e "${RED}Error: Not in a Supabase project directory.${NC}"
        echo "Please run this script from your project root."
        exit 1
    fi
    echo -e "${GREEN}✓ Supabase project found${NC}"
}

# Check if Edge Functions exist
check_edge_functions() {
    echo -e "${YELLOW}Checking for Edge Functions...${NC}"
    if [ ! -d "$FUNCTIONS_DIR" ]; then
        echo -e "${YELLOW}No Edge Functions directory found. Creating...${NC}"
        if [ "$DRY_RUN" = "false" ]; then
            mkdir -p "$FUNCTIONS_DIR"
        fi
    fi
    
    # Count existing functions
    function_count=$(find "$FUNCTIONS_DIR" -name "*.ts" -type f 2>/dev/null | wc -l)
    echo -e "${GREEN}✓ Found ${function_count} Edge Function(s)${NC}"
    
    if [ "$function_count" -eq 0 ]; then
        echo -e "${YELLOW}No Edge Functions to migrate. You can start with Deno 1.43 directly.${NC}"
        return 1
    fi
    return 0
}

# Update deno.json configuration
update_deno_config() {
    echo -e "${YELLOW}Updating deno.json configuration...${NC}"
    
    DENO_JSON_PATH="$FUNCTIONS_DIR/deno.json"
    
    if [ "$DRY_RUN" = "true" ]; then
        echo -e "${BLUE}[DRY RUN] Would create/update: $DENO_JSON_PATH${NC}"
        return
    fi
    
    # Create modern deno.json for Deno 1.43
    cat > "$DENO_JSON_PATH" << 'EOF'
{
  "importMap": "./import_map.json",
  "tasks": {
    "dev": "deno run --watch --allow-net --allow-read --allow-env main.ts",
    "test": "deno test --allow-net --allow-read --allow-env",
    "fmt": "deno fmt",
    "lint": "deno lint"
  },
  "lint": {
    "files": {
      "include": ["./"],
      "exclude": ["./generated/"]
    },
    "rules": {
      "tags": ["recommended"],
      "include": ["ban-untagged-todo"],
      "exclude": ["no-unused-vars"]
    }
  },
  "fmt": {
    "files": {
      "include": ["./"],
      "exclude": ["./generated/"]
    },
    "options": {
      "useTabs": false,
      "lineWidth": 100,
      "indentWidth": 2,
      "singleQuote": false,
      "proseWrap": "preserve"
    }
  },
  "nodeModulesDir": false,
  "vendor": true
}
EOF
    
    echo -e "${GREEN}✓ Updated deno.json${NC}"
}

# Update import_map.json
update_import_map() {
    echo -e "${YELLOW}Updating import_map.json...${NC}"
    
    IMPORT_MAP_PATH="$FUNCTIONS_DIR/import_map.json"
    
    if [ "$DRY_RUN" = "true" ]; then
        echo -e "${BLUE}[DRY RUN] Would create/update: $IMPORT_MAP_PATH${NC}"
        return
    fi
    
    # Create modern import map for Deno 1.43
    cat > "$IMPORT_MAP_PATH" << 'EOF'
{
  "imports": {
    "std/": "https://deno.land/std@0.224.0/",
    "http/": "https://deno.land/std@0.224.0/http/",
    "encoding/": "https://deno.land/std@0.224.0/encoding/",
    "crypto/": "https://deno.land/std@0.224.0/crypto/",
    "@supabase/supabase-js": "https://esm.sh/@supabase/supabase-js@2.43.0",
    "@supabase/functions-js": "https://esm.sh/@supabase/functions-js@2.4.0",
    "postgres": "https://deno.land/x/postgres@v0.19.3/mod.ts",
    "jsonwebtoken": "https://deno.land/x/djwt@v3.0.1/mod.ts",
    "cors": "https://deno.land/x/edge_cors@v0.2.1/mod.ts"
  }
}
EOF
    
    echo -e "${GREEN}✓ Updated import_map.json${NC}"
}

# Update individual Edge Functions
update_edge_functions() {
    echo -e "${YELLOW}Updating Edge Functions for Deno 1.43...${NC}"
    
    find "$FUNCTIONS_DIR" -name "*.ts" -type f | while read -r function_file; do
        echo -e "  Processing: ${function_file}"
        
        if [ "$DRY_RUN" = "true" ]; then
            echo -e "${BLUE}  [DRY RUN] Would update imports and syntax${NC}"
            continue
        fi
        
        # Backup original file
        cp "$function_file" "${function_file}.bak"
        
        # Update import statements
        # Replace old Deno.land/x URLs with std library
        sed -i 's|https://deno.land/x/oak@v[0-9.]\+|https://deno.land/std@0.224.0/http|g' "$function_file"
        sed -i 's|https://deno.land/x/cors@v[0-9.]\+|cors|g' "$function_file"
        
        # Update deprecated APIs
        # Deno.serve is now the standard
        if grep -q "serve(" "$function_file"; then
            sed -i 's/import { serve }/import { Deno.serve }/' "$function_file"
            sed -i 's/serve(/Deno.serve(/' "$function_file"
        fi
        
        # Update Response.json() usage
        sed -i 's/new Response(JSON\.stringify(\(.*\)), {/Response.json(\1, {/g' "$function_file"
        
        echo -e "${GREEN}  ✓ Updated${NC}"
    done
}

# Create example Edge Function for Deno 1.43
create_example_function() {
    echo -e "${YELLOW}Creating example Edge Function...${NC}"
    
    EXAMPLE_PATH="$FUNCTIONS_DIR/hello-deno-143/index.ts"
    
    if [ "$DRY_RUN" = "true" ]; then
        echo -e "${BLUE}[DRY RUN] Would create: $EXAMPLE_PATH${NC}"
        return
    fi
    
    mkdir -p "$(dirname "$EXAMPLE_PATH")"
    
    cat > "$EXAMPLE_PATH" << 'EOF'
// Example Edge Function for Deno 1.43
import { corsHeaders } from "cors";

interface RequestBody {
  name?: string;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Parse request body
    const body = await req.json() as RequestBody;
    const name = body.name || "World";

    // Return JSON response using Response.json()
    return Response.json(
      {
        message: `Hello ${name} from Deno 1.43!`,
        timestamp: new Date().toISOString(),
        deno_version: Deno.version.deno,
      },
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    // Error handling with proper response
    return Response.json(
      { error: error.message },
      {
        status: 400,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }
});
EOF
    
    echo -e "${GREEN}✓ Created example function: hello-deno-143${NC}"
}

# Update VS Code settings
update_vscode_settings() {
    echo -e "${YELLOW}Updating VS Code settings...${NC}"
    
    VSCODE_DIR=".vscode"
    SETTINGS_FILE="$VSCODE_DIR/settings.json"
    
    if [ "$DRY_RUN" = "true" ]; then
        echo -e "${BLUE}[DRY RUN] Would update: $SETTINGS_FILE${NC}"
        return
    fi
    
    mkdir -p "$VSCODE_DIR"
    
    # Create or update VS Code settings for Deno 1.43
    cat > "$SETTINGS_FILE" << 'EOF'
{
  "deno.enable": true,
  "deno.lint": true,
  "deno.unstable": false,
  "deno.enablePaths": ["supabase/functions"],
  "deno.importMap": "./supabase/functions/import_map.json",
  "deno.config": "./supabase/functions/deno.json",
  "[typescript]": {
    "editor.defaultFormatter": "denoland.vscode-deno"
  },
  "[typescriptreact]": {
    "editor.defaultFormatter": "denoland.vscode-deno"
  }
}
EOF
    
    echo -e "${GREEN}✓ Updated VS Code settings${NC}"
}

# Run migration
main() {
    echo -e "${BLUE}Starting Deno 1.43 migration...${NC}"
    echo
    
    check_supabase_project
    
    if check_edge_functions; then
        update_edge_functions
    fi
    
    update_deno_config
    update_import_map
    create_example_function
    update_vscode_settings
    
    echo
    echo -e "${GREEN}✓ Migration complete!${NC}"
    echo
    echo -e "${YELLOW}Next steps:${NC}"
    echo "1. Test your Edge Functions locally:"
    echo "   supabase functions serve hello-deno-143"
    echo
    echo "2. Deploy to Supabase:"
    echo "   supabase functions deploy"
    echo
    echo "3. Update your function calls to use Deno 1.43 features"
    echo
    
    if [ "$DRY_RUN" = "true" ]; then
        echo -e "${YELLOW}This was a dry run. To apply changes, run:${NC}"
        echo "   DRY_RUN=false $0"
    fi
}

# Handle command line arguments
case "${1:-}" in
    --dry-run)
        DRY_RUN=true
        ;;
    --help|-h)
        echo "Usage: $0 [--dry-run]"
        echo "  --dry-run    Show what would be done without making changes"
        exit 0
        ;;
esac

# Run the migration
main