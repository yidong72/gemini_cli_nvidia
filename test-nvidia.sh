#!/bin/bash
# Test script for NVIDIA API Provider implementation

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "=========================================="
echo "NVIDIA API Provider Test Script"
echo "=========================================="
echo ""

# Check if NVIDIA_API_KEY is set
if [ -z "$NVIDIA_API_KEY" ]; then
    echo -e "${RED}ERROR: NVIDIA_API_KEY environment variable is not set${NC}"
    echo "Please set it with: export NVIDIA_API_KEY=\"your-api-key\""
    exit 1
fi

echo -e "${GREEN}✓ NVIDIA_API_KEY is set${NC}"
echo ""

# Check if gemini CLI is available
if ! command -v gemini &> /dev/null; then
    echo -e "${RED}ERROR: 'gemini' command not found${NC}"
    echo "Please build and install the CLI first"
    exit 1
fi

echo -e "${GREEN}✓ Gemini CLI is available${NC}"
echo ""

# Test 1: Claude Opus 4.5
echo "=========================================="
echo "Test 1: Claude Opus 4.5"
echo "=========================================="
echo -e "${YELLOW}Running: gemini --model aws/anthropic/claude-opus-4-5 \"What is 2+2?\"${NC}"
echo ""
gemini --model aws/anthropic/claude-opus-4-5 "What is 2+2?"
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Test 1 passed${NC}"
else
    echo -e "${RED}✗ Test 1 failed${NC}"
fi
echo ""

# Test 2: Model alias (nvidia:claude)
echo "=========================================="
echo "Test 2: Model Alias (nvidia:claude)"
echo "=========================================="
echo -e "${YELLOW}Running: gemini --model nvidia:claude \"Hello!\"${NC}"
echo ""
gemini --model nvidia:claude "Hello!"
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Test 2 passed${NC}"
else
    echo -e "${RED}✗ Test 2 failed${NC}"
fi
echo ""

# Test 3: GPT-OSS-120B
echo "=========================================="
echo "Test 3: GPT-OSS-120B"
echo "=========================================="
echo -e "${YELLOW}Running: gemini --model nvidia/openai/gpt-oss-120b \"Tell me a short joke\"${NC}"
echo ""
gemini --model nvidia/openai/gpt-oss-120b "Tell me a short joke"
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Test 3 passed${NC}"
else
    echo -e "${RED}✗ Test 3 failed${NC}"
fi
echo ""

# Test 4: GPT-5.2-Codex
echo "=========================================="
echo "Test 4: GPT-5.2-Codex"
echo "=========================================="
echo -e "${YELLOW}Running: gemini --model azure/openai/gpt-5.2-codex \"Write a Python function to add two numbers\"${NC}"
echo ""
gemini --model azure/openai/gpt-5.2-codex "Write a Python function to add two numbers"
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Test 4 passed${NC}"
else
    echo -e "${RED}✗ Test 4 failed${NC}"
fi
echo ""

# Test 5: Default provider (should use NVIDIA if key is set)
echo "=========================================="
echo "Test 5: Default Provider"
echo "=========================================="
echo -e "${YELLOW}Running: gemini \"What is the capital of France?\"${NC}"
echo ""
gemini "What is the capital of France?"
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Test 5 passed${NC}"
else
    echo -e "${RED}✗ Test 5 failed${NC}"
fi
echo ""

echo "=========================================="
echo "All tests completed!"
echo "=========================================="
echo ""
echo "If any tests failed, check:"
echo "1. NVIDIA_API_KEY is valid"
echo "2. You have access to the requested models"
echo "3. Network connection to inference-api.nvidia.com"
echo "4. Check error messages above for details"
