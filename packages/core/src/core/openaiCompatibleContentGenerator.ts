/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  GenerateContentResponse,
  GenerateContentParameters,
  CountTokensParameters,
  CountTokensResponse,
  EmbedContentParameters,
  EmbedContentResponse,
  Content,
} from '@google/genai';
import OpenAI from 'openai';
import type { ContentGenerator } from './contentGenerator.js';
import {
  convertGeminiToOpenAI,
  convertOpenAIToGemini,
  convertOpenAIStreamChunkToGemini,
  createMockCountTokensResponse,
} from './openaiProtocolConverter.js';
import { debugLogger } from '../utils/debugLogger.js';

export interface OpenAICompatibleConfig {
  apiKey: string;
  baseURL: string;
  defaultModel?: string;
}

/**
 * ContentGenerator implementation for OpenAI-compatible APIs (including NVIDIA)
 */
export class OpenAICompatibleContentGenerator implements ContentGenerator {
  private client: OpenAI;
  private defaultModel: string;

  constructor(config: OpenAICompatibleConfig) {
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseURL,
    });
    this.defaultModel = config.defaultModel || 'gpt-3.5-turbo';
  }

  async generateContent(
    request: GenerateContentParameters,
    userPromptId: string,
  ): Promise<GenerateContentResponse> {
    try {
      debugLogger.debug(
        `OpenAI-compatible generateContent called with model: ${request.model || this.defaultModel}`,
      );

      const openaiParams = convertGeminiToOpenAI(request);
      openaiParams.model = request.model || this.defaultModel;

      // Claude models via NVIDIA/litellm don't accept both temperature and top_p
      // Remove top_p to avoid API errors
      if (this.isClaudeModel(openaiParams.model) && 'top_p' in openaiParams) {
        delete openaiParams.top_p;
      }

      // Check if this is a codex model (uses different endpoint)
      const isCodexModel = this.isCodexModel(openaiParams.model);

      if (isCodexModel) {
        // Codex models use the responses endpoint
        return await this.generateCodexContent(openaiParams);
      }

      // Standard models use chat.completions
      const completion = await this.client.chat.completions.create({
        ...openaiParams,
        stream: false,
      });

      return convertOpenAIToGemini(completion);
    } catch (error: unknown) {
      debugLogger.error('Error in OpenAI-compatible generateContent:', error);
      throw error;
    }
  }

  async generateContentStream(
    request: GenerateContentParameters,
    userPromptId: string,
  ): Promise<AsyncGenerator<GenerateContentResponse>> {
    const self = this;
    return (async function* () {
      try {
        debugLogger.debug(
          `OpenAI-compatible generateContentStream called with model: ${request.model || self.defaultModel}`,
        );

        const openaiParams = convertGeminiToOpenAI(request);
        openaiParams.model = request.model || self.defaultModel;

        // Claude models via NVIDIA/litellm don't accept both temperature and top_p
        // Remove top_p to avoid API errors
        if (self.isClaudeModel(openaiParams.model) && 'top_p' in openaiParams) {
          delete openaiParams.top_p;
        }

        // Check if this is a codex model
        const isCodexModel = self.isCodexModel(openaiParams.model);

        if (isCodexModel) {
          // Codex models don't support streaming, fall back to non-streaming
          const response = await self.generateCodexContent(openaiParams);
          yield response;
          return;
        }

        // Standard models use chat.completions with streaming
        const stream = await self.client.chat.completions.create({
          ...openaiParams,
          stream: true,
        });

        for await (const chunk of stream) {
          const geminiChunk = convertOpenAIStreamChunkToGemini(chunk);
          yield geminiChunk;
        }
      } catch (error: unknown) {
        debugLogger.error(
          'Error in OpenAI-compatible generateContentStream:',
          error,
        );
        throw error;
      }
    })();
  }

  async countTokens(
    request: CountTokensParameters,
  ): Promise<CountTokensResponse> {
    // OpenAI-compatible APIs typically don't provide a token counting endpoint
    // We'll create a mock response with an estimation
    debugLogger.debug(
      'OpenAI-compatible countTokens called (using estimation)',
    );

    let text = '';
    if (request.contents) {
      const contentsArray =
        typeof request.contents === 'string'
          ? [{ role: 'user', parts: [{ text: request.contents }] }]
          : Array.isArray(request.contents)
            ? request.contents
            : [request.contents];

      text = contentsArray
        .map((content: Content) => {
          if (!content.parts) return '';
          return content.parts
            .map((part) => ('text' in part ? part.text : ''))
            .join(' ');
        })
        .join(' ');
    }

    return createMockCountTokensResponse(text);
  }

  async embedContent(
    request: EmbedContentParameters,
  ): Promise<EmbedContentResponse> {
    // Most OpenAI-compatible APIs don't support embeddings or use a different endpoint
    throw new Error(
      'Embedding is not supported for OpenAI-compatible providers',
    );
  }

  /**
   * Check if the model is a Claude model
   */
  private isClaudeModel(model: string): boolean {
    return model.includes('claude');
  }

  /**
   * Check if the model is a codex model that uses the responses endpoint
   */
  private isCodexModel(model: string): boolean {
    return model.includes('codex');
  }

  /**
   * Generate content using the Responses API (for codex models)
   */
  private async generateCodexContent(
    openaiParams: any,
  ): Promise<GenerateContentResponse> {
    try {
      // Codex models use the Responses API with a different format
      // Convert messages to the input format expected by responses.create()
      const input = openaiParams.messages.map((msg: any) => ({
        role: msg.role,
        content: [
          {
            type: 'input_text',
            text: msg.content,
          },
        ],
      }));

      const response = await (this.client as any).responses.create({
        model: openaiParams.model,
        input: input,
        temperature: openaiParams.temperature,
        max_tokens: openaiParams.max_tokens,
      });

      // The response has output[0] for reasoning and output[1] for the message
      // Extract the actual message content from output[1]
      const messageContent = response.output?.[1]?.content?.[0]?.text || '';

      // Convert responses format to chat completion format for our converter
      const chatResponse: any = {
        id: response.id || 'codex-response',
        object: 'chat.completion',
        created: Date.now(),
        model: openaiParams.model,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: messageContent,
            },
            finish_reason: 'stop',
          },
        ],
        usage: response.usage,
      };

      return convertOpenAIToGemini(chatResponse as any);
    } catch (error: unknown) {
      debugLogger.error('Error in generateCodexContent:', error);
      throw error;
    }
  }
}
