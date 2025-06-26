#!/bin/bash
# Helper script for creating conventional commits

echo "Conventional Commit Helper"
echo "========================="
echo "Types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert"
echo ""

read -p "Type: " type
read -p "Scope (optional): " scope
read -p "Subject: " subject
read -p "Body (optional, press Enter to skip): " body
read -p "Breaking change? (y/N): " breaking

# Build commit message
if [ -n "$scope" ]; then
  commit_msg="$type($scope): $subject"
else
  commit_msg="$type: $subject"
fi

if [ -n "$body" ]; then
  commit_msg="$commit_msg\n\n$body"
fi

if [ "$breaking" = "y" ] || [ "$breaking" = "Y" ]; then
  read -p "Breaking change description: " breaking_desc
  commit_msg="$commit_msg\n\nBREAKING CHANGE: $breaking_desc"
fi

# Execute commit
echo -e "\nCommit message:\n$commit_msg\n"
read -p "Proceed with commit? (Y/n): " confirm

if [ "$confirm" != "n" ] && [ "$confirm" != "N" ]; then
  echo -e "$commit_msg" | git commit -F -
fi