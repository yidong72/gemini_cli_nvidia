/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { HybridTokenStorage } from '../mcp/token-storage/hybrid-token-storage.js';
import type { OAuthCredentials } from '../mcp/token-storage/types.js';
import { debugLogger } from '../utils/debugLogger.js';

const KEYCHAIN_SERVICE_NAME = 'gemini-cli-api-key';
const DEFAULT_API_KEY_ENTRY = 'default-api-key';
const NVIDIA_KEYCHAIN_SERVICE_NAME = 'gemini-cli-nvidia-api-key';
const NVIDIA_API_KEY_ENTRY = 'nvidia-api-key';

const storage = new HybridTokenStorage(KEYCHAIN_SERVICE_NAME);
const nvidiaStorage = new HybridTokenStorage(NVIDIA_KEYCHAIN_SERVICE_NAME);

/**
 * Load cached API key
 */
export async function loadApiKey(): Promise<string | null> {
  try {
    const credentials = await storage.getCredentials(DEFAULT_API_KEY_ENTRY);

    if (credentials?.token?.accessToken) {
      return credentials.token.accessToken;
    }

    return null;
  } catch (error: unknown) {
    // Log other errors but don't crash, just return null so user can re-enter key
    debugLogger.error('Failed to load API key from storage:', error);
    return null;
  }
}

/**
 * Save API key
 */
export async function saveApiKey(
  apiKey: string | null | undefined,
): Promise<void> {
  if (!apiKey || apiKey.trim() === '') {
    try {
      await storage.deleteCredentials(DEFAULT_API_KEY_ENTRY);
    } catch (error: unknown) {
      // Ignore errors when deleting, as it might not exist
      debugLogger.warn('Failed to delete API key from storage:', error);
    }
    return;
  }

  // Wrap API key in OAuthCredentials format as required by HybridTokenStorage
  const credentials: OAuthCredentials = {
    serverName: DEFAULT_API_KEY_ENTRY,
    token: {
      accessToken: apiKey,
      tokenType: 'ApiKey',
    },
    updatedAt: Date.now(),
  };

  await storage.setCredentials(credentials);
}

/**
 * Clear cached API key
 */
export async function clearApiKey(): Promise<void> {
  try {
    await storage.deleteCredentials(DEFAULT_API_KEY_ENTRY);
  } catch (error: unknown) {
    debugLogger.error('Failed to clear API key from storage:', error);
  }
}

/**
 * Load cached NVIDIA API key
 */
export async function loadNvidiaApiKey(): Promise<string | null> {
  try {
    const credentials = await nvidiaStorage.getCredentials(NVIDIA_API_KEY_ENTRY);

    if (credentials?.token?.accessToken) {
      return credentials.token.accessToken;
    }

    return null;
  } catch (error: unknown) {
    debugLogger.error('Failed to load NVIDIA API key from storage:', error);
    return null;
  }
}

/**
 * Save NVIDIA API key
 */
export async function saveNvidiaApiKey(
  apiKey: string | null | undefined,
): Promise<void> {
  if (!apiKey || apiKey.trim() === '') {
    try {
      await nvidiaStorage.deleteCredentials(NVIDIA_API_KEY_ENTRY);
    } catch (error: unknown) {
      debugLogger.warn('Failed to delete NVIDIA API key from storage:', error);
    }
    return;
  }

  const credentials: OAuthCredentials = {
    serverName: NVIDIA_API_KEY_ENTRY,
    token: {
      accessToken: apiKey,
      tokenType: 'ApiKey',
    },
    updatedAt: Date.now(),
  };

  await nvidiaStorage.setCredentials(credentials);
}

/**
 * Clear cached NVIDIA API key
 */
export async function clearNvidiaApiKey(): Promise<void> {
  try {
    await nvidiaStorage.deleteCredentials(NVIDIA_API_KEY_ENTRY);
  } catch (error: unknown) {
    debugLogger.error('Failed to clear NVIDIA API key from storage:', error);
  }
}
