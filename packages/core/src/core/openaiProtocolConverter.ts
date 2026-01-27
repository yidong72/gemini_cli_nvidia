/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GenerateContentResponse,
  type GenerateContentParameters,
  type Content,
  type Part,
  type CountTokensResponse,
  type FinishReason,
  type Tool,
} from '@google/genai';
import type {
  ChatCompletion,
  ChatCompletionChunk,
} from 'openai/resources/chat/completions';
import type { ChatCompletionCreateParamsNonStreaming } from 'openai/resources/chat/completions';

/**
 * Convert Gemini GenerateContentParameters to OpenAI ChatCompletionCreateParams
 */
export function convertGeminiToOpenAI(
  params: GenerateContentParameters,
): ChatCompletionCreateParamsNonStreaming {
  const messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }> = [];

  // Add system instruction if present
  if (params.config?.systemInstruction) {
    const systemContent = extractTextFromContentUnion(
      params.config.systemInstruction,
    );
    if (systemContent) {
      messages.push({
        role: 'system',
        content: systemContent,
      });
    }
  }

  // Convert contents array to messages
  if (params.contents) {
    const contentsArray = normalizeContentListUnion(params.contents);

    for (const content of contentsArray) {
      const role = convertRole(content.role || 'user');
      const textContent = extractTextFromContent(content);

      if (textContent) {
        messages.push({
          role,
          content: textContent,
        });
      }
    }
  }

  const openaiParams: ChatCompletionCreateParamsNonStreaming = {
    model: params.model || 'gpt-3.5-turbo',
    messages,
  };

  // Add generation config parameters from config
  if (params.config) {
    if (params.config.temperature !== undefined) {
      openaiParams.temperature = params.config.temperature;
    }
    if (params.config.topP !== undefined) {
      openaiParams.top_p = params.config.topP;
    }
    if (params.config.maxOutputTokens !== undefined) {
      openaiParams.max_tokens = params.config.maxOutputTokens;
    }
    if (params.config.stopSequences) {
      openaiParams.stop = params.config.stopSequences;
    }

    // Add thinking/reasoning support for NVIDIA models
    if ((params.config as any).thinkingConfig) {
      const thinkingConfig = (params.config as any).thinkingConfig;
      const model = params.model || '';

      // Claude models (aws/anthropic/*): Use Extended Thinking
      if (model.includes('claude')) {
        if (thinkingConfig.includeThoughts) {
          const budgetTokens = thinkingConfig.thinkingBudget || 31999;
          (openaiParams as any).thinking = {
            type: 'enabled',
            budget_tokens: budgetTokens,
          };
          // Temperature must be 1 when thinking is enabled
          openaiParams.temperature = 1;
          // Ensure max_tokens > budget_tokens
          if (!openaiParams.max_tokens || openaiParams.max_tokens <= budgetTokens) {
            openaiParams.max_tokens = budgetTokens + 5000;
          }
        }
      }
      // GPT models (nvidia/openai/*, but NOT codex): Use Reasoning Effort
      else if (model.includes('gpt-oss') || (model.includes('gpt') && !model.includes('codex'))) {
        if (thinkingConfig.includeThoughts) {
          // Map thinking budget to reasoning effort level
          const budgetTokens = thinkingConfig.thinkingBudget || 8192;
          let reasoningLevel = 'medium';
          if (budgetTokens < 5000) {
            reasoningLevel = 'low';
          } else if (budgetTokens > 15000) {
            reasoningLevel = 'high';
          }
          (openaiParams as any).reasoning_effort = reasoningLevel;
        }
      }
      // GPT-5.2 Codex: Uses Responses API (different handling needed in caller)
      // Mark that this model needs Responses API
      if (model.includes('gpt-5.2-codex') || model.includes('codex')) {
        (openaiParams as any)._needsResponsesAPI = true;
      }
    }

    // Convert tools if present
    if (params.config.tools && params.config.tools.length > 0) {
      const toolsArray: Tool[] = [];
      for (const toolUnion of params.config.tools) {
        // Check if it's a regular Tool with functionDeclarations
        if ('functionDeclarations' in toolUnion) {
          toolsArray.push(toolUnion as Tool);
        }
      }

      openaiParams.tools = toolsArray.map((tool) => ({
        type: 'function' as const,
        function: {
          name: tool.functionDeclarations?.[0]?.name || 'unknown',
          description: tool.functionDeclarations?.[0]?.description,
          parameters: tool.functionDeclarations?.[0]?.parameters as any,
        },
      }));
    }
  }

  return openaiParams;
}

/**
 * Convert OpenAI ChatCompletion to Gemini GenerateContentResponse
 */
export function convertOpenAIToGemini(
  completion: ChatCompletion,
): GenerateContentResponse {
  const choice = completion.choices[0];
  const message = choice?.message;

  const parts: Part[] = [];

  if (message?.content) {
    parts.push({ text: message.content });
  }

  // Handle function/tool calls
  if (message?.tool_calls && message.tool_calls.length > 0) {
    for (const toolCall of message.tool_calls) {
      parts.push({
        functionCall: {
          name: toolCall.function.name,
          args: JSON.parse(toolCall.function.arguments || '{}'),
        },
      });
    }
  }

  const response = new GenerateContentResponse();
  response.candidates = [
    {
      content: {
        parts,
        role: 'model',
      },
      finishReason: convertFinishReason(choice?.finish_reason),
      index: choice?.index || 0,
    },
  ];
  response.usageMetadata = completion.usage
    ? {
        promptTokenCount: completion.usage.prompt_tokens,
        candidatesTokenCount: completion.usage.completion_tokens,
        totalTokenCount: completion.usage.total_tokens,
      }
    : undefined;

  return response;
}

/**
 * Convert OpenAI streaming chunk to Gemini GenerateContentResponse
 */
export function convertOpenAIStreamChunkToGemini(
  chunk: ChatCompletionChunk,
): GenerateContentResponse {
  const choice = chunk.choices[0];
  const delta = choice?.delta;

  const parts: Part[] = [];

  if (delta?.content) {
    parts.push({ text: delta.content });
  }

  // Handle function/tool calls in streaming
  if (delta?.tool_calls && delta.tool_calls.length > 0) {
    for (const toolCall of delta.tool_calls) {
      if (toolCall.function?.name) {
        parts.push({
          functionCall: {
            name: toolCall.function.name,
            args: JSON.parse(toolCall.function.arguments || '{}'),
          },
        });
      }
    }
  }

  const response = new GenerateContentResponse();
  response.candidates = [
    {
      content: {
        parts,
        role: 'model',
      },
      finishReason: convertFinishReason(choice?.finish_reason),
      index: choice?.index || 0,
    },
  ];

  return response;
}

/**
 * Normalize ContentListUnion to an array of Content objects
 */
function normalizeContentListUnion(contents: any): Content[] {
  if (typeof contents === 'string') {
    return [{ role: 'user', parts: [{ text: contents }] }];
  }
  if (Array.isArray(contents)) {
    return contents.map((item) => {
      if (typeof item === 'string') {
        return { role: 'user', parts: [{ text: item }] };
      }
      if ('text' in item || 'inlineData' in item || 'functionCall' in item) {
        // It's a Part
        return { role: 'user', parts: [item] };
      }
      // It's already a Content
      return item;
    });
  }
  // Single Content object
  return [contents];
}

/**
 * Extract text content from ContentUnion
 */
function extractTextFromContentUnion(content: any): string {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    // Array of parts
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if ('text' in part) return part.text;
        return '';
      })
      .join('\n');
  }
  if ('parts' in content) {
    return extractTextFromContent(content);
  }
  if ('text' in content) {
    return content.text;
  }
  return '';
}

/**
 * Extract text content from Gemini Content object
 */
function extractTextFromContent(content: Content): string {
  if (!content.parts) {
    return '';
  }

  return content.parts
    .map((part) => {
      if ('text' in part && part.text) {
        return part.text;
      }
      if ('inlineData' in part) {
        return '[Binary data]';
      }
      if ('functionCall' in part) {
        return `[Function call: ${part.functionCall?.name}]`;
      }
      if ('functionResponse' in part) {
        return `[Function response: ${part.functionResponse?.name}]`;
      }
      return '';
    })
    .join('\n');
}

/**
 * Convert Gemini role to OpenAI role
 */
function convertRole(role: string): 'system' | 'user' | 'assistant' {
  switch (role) {
    case 'user':
      return 'user';
    case 'model':
      return 'assistant';
    default:
      return 'user';
  }
}

/**
 * Convert OpenAI finish_reason to Gemini FinishReason
 */
function convertFinishReason(
  finishReason?: string | null,
): FinishReason | undefined {
  if (!finishReason) {
    return undefined;
  }

  switch (finishReason) {
    case 'stop':
      return 'STOP' as FinishReason;
    case 'length':
      return 'MAX_TOKENS' as FinishReason;
    case 'content_filter':
      return 'SAFETY' as FinishReason;
    case 'function_call':
    case 'tool_calls':
      return 'STOP' as FinishReason;
    default:
      return 'OTHER' as FinishReason;
  }
}

/**
 * Create a mock CountTokensResponse (OpenAI doesn't provide token counting endpoint)
 */
export function createMockCountTokensResponse(
  text: string,
): CountTokensResponse {
  // Simple estimation: ~4 characters per token (rough approximation)
  const estimatedTokens = Math.ceil(text.length / 4);

  return {
    totalTokens: estimatedTokens,
  };
}
