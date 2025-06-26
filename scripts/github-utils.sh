#!/bin/bash

# GitHub Utilities Script
# Common operations for managing GitHub repositories

# Configuration
ORG_NAME="${ORG:-nazalkassm}"
REPO_NAME="${REPO:-apex-portfolio}"

# Color codes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Function to display menu
show_menu() {
    echo -e "${GREEN}GitHub Repository Management${NC}"
    echo "Repository: $ORG_NAME/$REPO_NAME"
    echo ""
    echo "1. Add collaborator"
    echo "2. Remove collaborator"
    echo "3. List collaborators"
    echo "4. Create release"
    echo "5. List open issues"
    echo "6. List open PRs"
    echo "7. Create branch"
    echo "8. Delete branch"
    echo "9. Update branch protection"
    echo "10. View repository stats"
    echo "11. Clone repository"
    echo "12. Create issue"
    echo "13. Create PR"
    echo "14. Setup webhook"
    echo "15. Backup repository"
    echo "0. Exit"
    echo ""
}

# Function implementations
add_collaborator() {
    read -p "Enter username to add: " username
    read -p "Enter permission (pull/push/admin) [push]: " permission
    permission=${permission:-push}
    
    gh api \
        --method PUT \
        -H "Accept: application/vnd.github+json" \
        "/repos/$ORG_NAME/$REPO_NAME/collaborators/$username" \
        --field permission="$permission"
    
    echo -e "${GREEN}✓ Added $username with $permission permission${NC}"
}

remove_collaborator() {
    read -p "Enter username to remove: " username
    
    gh api \
        --method DELETE \
        -H "Accept: application/vnd.github+json" \
        "/repos/$ORG_NAME/$REPO_NAME/collaborators/$username"
    
    echo -e "${GREEN}✓ Removed $username${NC}"
}

list_collaborators() {
    echo -e "${YELLOW}Collaborators:${NC}"
    gh api \
        -H "Accept: application/vnd.github+json" \
        "/repos/$ORG_NAME/$REPO_NAME/collaborators" \
        --jq '.[] | "\(.login) - \(.permissions.admin // false | if . then "admin" elif .permissions.push then "push" else "pull" end)"'
}

create_release() {
    read -p "Enter tag name (e.g., v1.0.0): " tag
    read -p "Enter release title: " title
    read -p "Enter release notes (or press Enter to open editor): " notes
    
    if [ -z "$notes" ]; then
        gh release create "$tag" \
            --repo "$ORG_NAME/$REPO_NAME" \
            --title "$title" \
            --notes-file -
    else
        gh release create "$tag" \
            --repo "$ORG_NAME/$REPO_NAME" \
            --title "$title" \
            --notes "$notes"
    fi
    
    echo -e "${GREEN}✓ Release $tag created${NC}"
}

list_issues() {
    echo -e "${YELLOW}Open Issues:${NC}"
    gh issue list \
        --repo "$ORG_NAME/$REPO_NAME" \
        --limit 20
}

list_prs() {
    echo -e "${YELLOW}Open Pull Requests:${NC}"
    gh pr list \
        --repo "$ORG_NAME/$REPO_NAME" \
        --limit 20
}

create_branch() {
    read -p "Enter new branch name: " branch
    read -p "Create from branch [main]: " base
    base=${base:-main}
    
    # Clone, create branch, and push
    TEMP_DIR=$(mktemp -d)
    cd "$TEMP_DIR"
    gh repo clone "$ORG_NAME/$REPO_NAME" . -- --quiet
    git checkout -b "$branch" "origin/$base"
    git push -u origin "$branch"
    cd - > /dev/null
    rm -rf "$TEMP_DIR"
    
    echo -e "${GREEN}✓ Branch $branch created${NC}"
}

delete_branch() {
    read -p "Enter branch name to delete: " branch
    read -p "Are you sure? (y/n): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        gh api \
            --method DELETE \
            -H "Accept: application/vnd.github+json" \
            "/repos/$ORG_NAME/$REPO_NAME/git/refs/heads/$branch"
        
        echo -e "${GREEN}✓ Branch $branch deleted${NC}"
    fi
}

update_branch_protection() {
    echo "Updating branch protection for main branch..."
    
    # Show current settings
    echo -e "${YELLOW}Current settings:${NC}"
    gh api \
        -H "Accept: application/vnd.github+json" \
        "/repos/$ORG_NAME/$REPO_NAME/branches/main/protection" \
        --jq '{
            reviews: .required_pull_request_reviews.required_approving_review_count,
            dismiss_stale: .required_pull_request_reviews.dismiss_stale_reviews,
            require_conversation: .required_conversation_resolution,
            allow_force_push: .allow_force_pushes
        }' 2>/dev/null || echo "No protection rules set"
    
    read -p "Update settings? (y/n): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Required approvals (1-6) [1]: " approvals
        approvals=${approvals:-1}
        
        gh api \
            --method PUT \
            -H "Accept: application/vnd.github+json" \
            "/repos/$ORG_NAME/$REPO_NAME/branches/main/protection" \
            --field required_pull_request_reviews[required_approving_review_count]="$approvals" \
            --field required_pull_request_reviews[dismiss_stale_reviews]=true \
            --field required_conversation_resolution=true \
            --field allow_force_pushes=false \
            --field allow_deletions=false
        
        echo -e "${GREEN}✓ Branch protection updated${NC}"
    fi
}

view_stats() {
    echo -e "${YELLOW}Repository Statistics:${NC}"
    
    # Get repo data
    REPO_DATA=$(gh api "/repos/$ORG_NAME/$REPO_NAME")
    
    echo "$REPO_DATA" | jq -r '
        "Name: \(.full_name)",
        "Description: \(.description // "No description")",
        "Private: \(.private)",
        "Stars: \(.stargazers_count)",
        "Forks: \(.forks_count)",
        "Open Issues: \(.open_issues_count)",
        "Language: \(.language // "Not detected")",
        "Size: \(.size) KB",
        "Created: \(.created_at | split("T")[0])",
        "Updated: \(.updated_at | split("T")[0])"
    '
    
    # Get contributors count
    CONTRIBUTORS=$(gh api "/repos/$ORG_NAME/$REPO_NAME/contributors" --jq 'length')
    echo "Contributors: $CONTRIBUTORS"
    
    # Get branches count
    BRANCHES=$(gh api "/repos/$ORG_NAME/$REPO_NAME/branches" --jq 'length')
    echo "Branches: $BRANCHES"
}

clone_repo() {
    read -p "Clone to directory [./$REPO_NAME]: " dir
    dir=${dir:-./$REPO_NAME}
    
    gh repo clone "$ORG_NAME/$REPO_NAME" "$dir"
    echo -e "${GREEN}✓ Repository cloned to $dir${NC}"
}

create_issue() {
    gh issue create --repo "$ORG_NAME/$REPO_NAME"
}

create_pr() {
    # Check if we're in a git repo
    if ! git rev-parse --git-dir > /dev/null 2>&1; then
        echo -e "${RED}Error: Not in a git repository${NC}"
        return
    fi
    
    gh pr create --repo "$ORG_NAME/$REPO_NAME"
}

setup_webhook() {
    read -p "Enter webhook URL: " url
    read -p "Enter secret (or press Enter for none): " secret
    read -p "Events (comma-separated, e.g., push,pull_request) [push]: " events
    events=${events:-push}
    
    # Convert comma-separated to JSON array
    events_json=$(echo "$events" | jq -R 'split(",") | map(gsub("^\\s+|\\s+$";""))')
    
    if [ -n "$secret" ]; then
        gh api \
            --method POST \
            -H "Accept: application/vnd.github+json" \
            "/repos/$ORG_NAME/$REPO_NAME/hooks" \
            --field name="web" \
            --field active=true \
            --field events="$events_json" \
            --field config[url]="$url" \
            --field config[content_type]="json" \
            --field config[secret]="$secret"
    else
        gh api \
            --method POST \
            -H "Accept: application/vnd.github+json" \
            "/repos/$ORG_NAME/$REPO_NAME/hooks" \
            --field name="web" \
            --field active=true \
            --field events="$events_json" \
            --field config[url]="$url" \
            --field config[content_type]="json"
    fi
    
    echo -e "${GREEN}✓ Webhook created${NC}"
}

backup_repo() {
    BACKUP_DIR="backup-$REPO_NAME-$(date +%Y%m%d-%H%M%S)"
    echo "Creating backup in $BACKUP_DIR..."
    
    # Clone with all branches
    git clone --mirror "https://github.com/$ORG_NAME/$REPO_NAME.git" "$BACKUP_DIR"
    
    # Also backup issues, PRs, and wiki
    mkdir -p "$BACKUP_DIR/metadata"
    
    echo "Backing up issues..."
    gh issue list --repo "$ORG_NAME/$REPO_NAME" --limit 1000 --json number,title,body,state,labels,assignees,createdAt,updatedAt > "$BACKUP_DIR/metadata/issues.json"
    
    echo "Backing up pull requests..."
    gh pr list --repo "$ORG_NAME/$REPO_NAME" --limit 1000 --state all --json number,title,body,state,labels,assignees,createdAt,updatedAt > "$BACKUP_DIR/metadata/pull_requests.json"
    
    # Create archive
    tar -czf "$BACKUP_DIR.tar.gz" "$BACKUP_DIR"
    rm -rf "$BACKUP_DIR"
    
    echo -e "${GREEN}✓ Backup created: $BACKUP_DIR.tar.gz${NC}"
}

# Main loop
while true; do
    show_menu
    read -p "Select option: " choice
    
    case $choice in
        1) add_collaborator ;;
        2) remove_collaborator ;;
        3) list_collaborators ;;
        4) create_release ;;
        5) list_issues ;;
        6) list_prs ;;
        7) create_branch ;;
        8) delete_branch ;;
        9) update_branch_protection ;;
        10) view_stats ;;
        11) clone_repo ;;
        12) create_issue ;;
        13) create_pr ;;
        14) setup_webhook ;;
        15) backup_repo ;;
        0) echo "Exiting..."; exit 0 ;;
        *) echo -e "${RED}Invalid option${NC}" ;;
    esac
    
    echo ""
    read -p "Press Enter to continue..."
    clear
done