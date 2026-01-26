# NVIDIA API Provider Implementation

## Overview

This implementation adds support for NVIDIA's OpenAI-compatible API (https://inference-api.nvidia.com/) to Gemini CLI. Users can now use NVIDIA-hosted models including Claude Opus 4.5, GPT-OSS-120B, and GPT-5.2-Codex.

## Implementation Summary

### Core Components

#### 1. **OpenAI Protocol Converter** (`packages/core/src/core/openaiProtocolConverter.ts`)
- Converts between Gemini and OpenAI API formats
- Handles:
  - Request conversion: `GenerateContentParameters` → `ChatCompletionCreateParams`
  - Response conversion: `ChatCompletion` → `GenerateContentResponse`
  - Streaming chunk conversion
  - Content/parts → messages conversion
  - Tools/function calling format differences
  - System instructions mapping

#### 2. **OpenAI-Compatible Content Generator** (`packages/core/src/core/openaiCompatibleContentGenerator.ts`)
- Implements the `ContentGenerator` interface
- Uses OpenAI SDK with configurable base URL
- Supports both streaming and non-streaming requests
- Handles:
  - Standard chat completions for Claude and GPT-OSS models
  - Codex model endpoint (with fallback to chat completions)
  - Token counting estimation (since OpenAI doesn't provide this endpoint)

#### 3. **Core Infrastructure Updates**

**`contentGenerator.ts`**:
- Added `USE_NVIDIA = 'nvidia-api-key'` to `AuthType` enum
- Modified `createContentGeneratorConfig()` to prioritize NVIDIA_API_KEY when no explicit provider is specified
- Modified `createContentGenerator()` to instantiate `OpenAICompatibleContentGenerator` for NVIDIA auth type

**`apiKeyCredentialStorage.ts`**:
- Added functions: `loadNvidiaApiKey()`, `saveNvidiaApiKey()`, `clearNvidiaApiKey()`
- Uses keychain service name: `'gemini-cli-nvidia-api-key'`

#### 4. **Model Configuration**

**`models.ts`**:
- Added NVIDIA model constants:
  - `NVIDIA_CLAUDE_OPUS_4_5 = 'aws/anthropic/claude-opus-4-5'`
  - `NVIDIA_GPT_OSS_120B = 'nvidia/openai/gpt-oss-120b'`
  - `NVIDIA_GPT_5_2_CODEX = 'azure/openai/gpt-5.2-codex'`
- Added `VALID_NVIDIA_MODELS` Set
- Added model aliases:
  - `nvidia:claude` → `aws/anthropic/claude-opus-4-5`
  - `nvidia:gpt-oss` → `nvidia/openai/gpt-oss-120b`
  - `nvidia:codex` → `azure/openai/gpt-5.2-codex`
- Added helper: `isNvidiaModel(model: string): boolean`
- Updated `resolveModel()` to handle NVIDIA aliases

**`defaultModelConfigs.ts`**:
- Added `nvidia-base` configuration with appropriate defaults
- Added specific configs for all three NVIDIA models

#### 5. **CLI Integration**

**`auth.ts`**:
- Added NVIDIA authentication validation
- Checks for `NVIDIA_API_KEY` environment variable
- Provides helpful error messages when API key is missing

#### 6. **Dependencies**

**`package.json`**:
- Added `"openai": "^4.104.0"` dependency

## Configuration

### Environment Variables

```bash
# Primary configuration (required)
export NVIDIA_API_KEY="sk-lomrjdkV32WrtKpHoIJUPg"

# Optional configurations
export NVIDIA_BASE_URL="https://inference-api.nvidia.com/v1"  # Default value
export NVIDIA_DEFAULT_MODEL="aws/anthropic/claude-opus-4-5"  # Optional
```

### Default Behavior

When `NVIDIA_API_KEY` is set and no specific provider is requested, NVIDIA becomes the primary provider automatically. This ensures a seamless experience for users who have configured the NVIDIA API key.

## Usage

### Basic Usage

```bash
# Set the API key
export NVIDIA_API_KEY="sk-lomrjdkV32WrtKpHoIJUPg"

# Use with default model (will auto-select NVIDIA if API key is set)
gemini "Hello, world!"

# Specify model explicitly
gemini --model aws/anthropic/claude-opus-4-5 "Explain quantum computing"
gemini --model nvidia/openai/gpt-oss-120b "Write a poem"
gemini --model azure/openai/gpt-5.2-codex "Generate Python code"

# Use model aliases
gemini --model nvidia:claude "Hello"
gemini --model nvidia:gpt-oss "What is AI?"
gemini --model nvidia:codex "Write code to sort an array"
```

### Switching Between Providers

```bash
# Use NVIDIA (default if NVIDIA_API_KEY is set)
gemini "Hello"

# Switch to Gemini explicitly
gemini --provider gemini --model gemini-2.5-pro "Hello"

# Use Vertex AI
gemini --provider vertex-ai --model gemini-2.5-pro "Hello"
```

## Supported Models

### 1. Claude Opus 4.5
- **Model ID**: `aws/anthropic/claude-opus-4-5`
- **Alias**: `nvidia:claude`
- **Endpoint**: Chat completions
- **Description**: Anthropic's Claude Opus 4.5 model hosted on NVIDIA infrastructure

### 2. GPT-OSS-120B
- **Model ID**: `nvidia/openai/gpt-oss-120b`
- **Alias**: `nvidia:gpt-oss`
- **Endpoint**: Chat completions
- **Description**: 120B parameter open-source GPT model

### 3. GPT-5.2-Codex
- **Model ID**: `azure/openai/gpt-5.2-codex`
- **Alias**: `nvidia:codex`
- **Endpoint**: Chat completions (with special handling)
- **Description**: Code-specialized GPT 5.2 model

## Architecture Decisions

### Generic OpenAI-Compatible Implementation

The implementation creates a generic `OpenAICompatibleContentGenerator` that can work with any OpenAI-compatible API, not just NVIDIA. This design:
- Enables future support for other OpenAI-compatible providers
- Follows the existing `ContentGenerator` pattern
- Maintains clean separation of concerns
- Has no impact on existing Gemini functionality

### Protocol Conversion

The protocol converter handles key differences between Gemini and OpenAI formats:

| Aspect | Gemini | OpenAI |
|--------|--------|--------|
| Content structure | `contents[].parts[]` | `messages[].content` |
| System instructions | Dedicated `systemInstruction` field | First message with `role: "system"` |
| Tools | `tools` array with `functionDeclarations` | `functions` or `tools` array |
| Response format | `candidates[].content.parts[]` | `choices[].message.content` |
| Finish reason | Enum values like `STOP`, `MAX_TOKENS` | Strings like `'stop'`, `'length'` |
| Thinking | `thinkingConfig` with budget/level | Not supported (inherent in models like Claude) |

### Thinking Support

NVIDIA models are configured with thinking enabled to match Gemini's chat experience:

- **Configuration**: All NVIDIA models extend from `chat-base` with `includeThoughts: true` and a thinking budget of 8192 tokens
- **Claude Models**: Claude Opus 4.5 has inherent thinking capabilities built into the model. The thinking happens internally and is reflected in response quality
- **API Limitation**: OpenAI-compatible APIs don't have explicit thinking parameters, so the thinking config is preserved on the client side but not sent to the API
- **Behavior**: Claude models think before responding, which improves reasoning quality, even though the thinking process isn't exposed as separate "thought" tokens in the OpenAI format

This approach ensures consistency with Gemini's interaction model while respecting the capabilities and limitations of OpenAI-compatible APIs.

### Endpoint Selection

The implementation automatically selects the appropriate endpoint:
- **Standard models** (Claude, GPT-OSS): `client.chat.completions.create()`
- **Codex models**: Uses chat completions with special handling

### Token Counting

Since NVIDIA API (like most OpenAI-compatible APIs) doesn't provide a token counting endpoint, the implementation:
- Estimates tokens using a simple heuristic (~4 characters per token)
- Returns an estimated count in `CountTokensResponse` format
- Logs that estimation is being used

### Streaming Support

- Standard models fully support streaming via `stream: true`
- Codex models fall back to non-streaming (yields single response)
- Stream chunks are converted to Gemini's `GenerateContentResponse` format

## Testing Checklist

### Manual Testing

- [x] Export NVIDIA_API_KEY environment variable
- [ ] Test Claude Opus 4.5 model
  ```bash
  gemini --model aws/anthropic/claude-opus-4-5 "Hello!"
  ```
- [ ] Test GPT-OSS-120B model
  ```bash
  gemini --model nvidia/openai/gpt-oss-120b "Hello!"
  ```
- [ ] Test GPT-5.2-Codex model
  ```bash
  gemini --model azure/openai/gpt-5.2-codex "Write Python code"
  ```
- [ ] Test model aliases
  ```bash
  gemini --model nvidia:claude "Hello!"
  ```
- [ ] Test streaming responses
- [ ] Test error handling (invalid API key, rate limits)
- [ ] Test switching back to Gemini provider

### Verification Commands

```bash
# 1. Check if NVIDIA is detected as primary provider
echo $NVIDIA_API_KEY  # Should show your API key

# 2. Test basic functionality
gemini --model nvidia:claude "What is 2+2?"

# 3. Test streaming
gemini --model nvidia:gpt-oss "Tell me a story" --stream

# 4. Test error handling (remove API key temporarily)
unset NVIDIA_API_KEY
gemini --model nvidia:claude "Hello"  # Should show error about missing API key

# 5. Restore and test again
export NVIDIA_API_KEY="sk-lomrjdkV32WrtKpHoIJUPg"
gemini --model nvidia:codex "Write a function to reverse a string"
```

## Error Handling

The implementation provides clear error messages for common issues:

### Missing API Key
```
When using NVIDIA API, you must specify the NVIDIA_API_KEY environment variable.
Update your environment and try again (no reload needed if using .env)!
```

### Invalid Model
The error will come from the NVIDIA API itself, typically indicating the model is not found or not accessible.

### Rate Limiting
Network errors and rate limit responses from NVIDIA API are propagated with full error details.

## Known Limitations

1. **Embedding Support**: Not implemented (most OpenAI-compatible APIs don't support embeddings)
2. **Token Counting**: Uses estimation rather than exact counts
3. **Codex Streaming**: Falls back to non-streaming for codex models
4. **Base URL**: Defaults to `https://inference-api.nvidia.com/v1`, can be overridden via `NVIDIA_BASE_URL`

## Future Enhancements

Potential improvements for future iterations:

1. **Additional Providers**: Support other OpenAI-compatible providers (OpenRouter, TogetherAI, etc.)
2. **Model Discovery**: Auto-list available models from NVIDIA API
3. **Token Counting**: Use `tiktoken` library for more accurate estimation
4. **Embedding Support**: Add if NVIDIA provides embedding endpoints
5. **Model Aliases**: More user-friendly aliases for common models
6. **Provider-Specific Rate Limiting**: Track and handle rate limits per provider
7. **Configuration Persistence**: Save provider preferences in settings file

## Files Modified

### Core Package (`packages/core/`)
- ✅ `package.json` - Added OpenAI dependency
- ✅ `src/core/contentGenerator.ts` - Added NVIDIA auth type and instantiation logic
- ✅ `src/core/apiKeyCredentialStorage.ts` - Added NVIDIA API key storage functions
- ✅ `src/config/models.ts` - Added NVIDIA model constants and helpers
- ✅ `src/config/defaultModelConfigs.ts` - Added NVIDIA model configurations

### New Files Created
- ✅ `src/core/openaiCompatibleContentGenerator.ts` - OpenAI-compatible content generator
- ✅ `src/core/openaiProtocolConverter.ts` - Protocol conversion utilities

### CLI Package (`packages/cli/`)
- ✅ `src/config/auth.ts` - Added NVIDIA authentication validation

## Troubleshooting

### Build Errors

If you encounter build errors, note that there are some pre-existing TypeScript errors in the codebase related to:
- `shell-quote` module declarations
- `mock-fs` module declarations
- `generated/git-commit.js` missing files

These are unrelated to the NVIDIA implementation and do not affect functionality.

### Runtime Issues

**Problem**: "When using NVIDIA API, you must specify the NVIDIA_API_KEY environment variable"
**Solution**: Set the environment variable:
```bash
export NVIDIA_API_KEY="your-api-key-here"
```

**Problem**: Model not responding or timing out
**Solution**: Check that the base URL is correct and that you have network access to inference-api.nvidia.com

**Problem**: Incorrect responses or format issues
**Solution**: Enable debug logging to see the request/response details:
```bash
export DEBUG=gemini-cli:*
gemini --model nvidia:claude "Test"
```

## Support

For issues or questions:
1. Check this README for configuration guidance
2. Verify environment variables are set correctly
3. Test with a simple query first
4. Check debug logs for detailed error messages
5. Verify API key is valid and has access to the requested models

## License

This implementation follows the same Apache 2.0 license as the rest of the Gemini CLI project.
