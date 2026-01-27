/**
 * Test script to verify NVIDIA reasoning fix
 *
 * This script tests that thinkingConfig is properly converted to
 * API-level reasoning parameters for each NVIDIA model type.
 */

import { convertGeminiToOpenAI } from './packages/core/src/core/openaiProtocolConverter.js';
import type { GenerateContentParameters } from '@google/genai';

console.log('Testing NVIDIA Reasoning Fix');
console.log('=' .repeat(70));

// Test 1: Claude Opus 4.5 - Extended Thinking
console.log('\n1. Testing Claude Opus 4.5 (Extended Thinking)');
console.log('-'.repeat(70));

const claudeParams: any = {
  model: 'aws/anthropic/claude-opus-4-5',
  contents: [
    {
      role: 'user',
      parts: [{ text: 'Solve this logic puzzle step by step.' }]
    }
  ],
  config: {
    thinkingConfig: {
      includeThoughts: true,
      thinkingBudget: 31999
    },
    temperature: 1,
    maxOutputTokens: 40000
  }
};

const claudeResult = convertGeminiToOpenAI(claudeParams);
console.log('Input thinkingConfig:', claudeParams.config.thinkingConfig);
console.log('Output parameters:');
console.log('  - thinking:', (claudeResult as any).thinking);
console.log('  - temperature:', claudeResult.temperature);
console.log('  - max_tokens:', claudeResult.max_tokens);

// Verify
const claudeCorrect =
  (claudeResult as any).thinking?.type === 'enabled' &&
  (claudeResult as any).thinking?.budget_tokens === 31999 &&
  claudeResult.temperature === 1 &&
  (claudeResult.max_tokens || 0) > 31999;

console.log('✓ Result:', claudeCorrect ? 'PASS' : 'FAIL');

// Test 2: GPT-OSS 120B - Reasoning Effort (High)
console.log('\n2. Testing GPT-OSS 120B with High Budget (Reasoning Effort)');
console.log('-'.repeat(70));

const gptHighParams: any = {
  model: 'nvidia/openai/gpt-oss-120b',
  contents: [
    {
      role: 'user',
      parts: [{ text: 'Complex algorithmic problem.' }]
    }
  ],
  config: {
    thinkingConfig: {
      includeThoughts: true,
      thinkingBudget: 20000  // > 15000, should map to "high"
    }
  }
};

const gptHighResult = convertGeminiToOpenAI(gptHighParams);
console.log('Input thinkingConfig:', gptHighParams.config.thinkingConfig);
console.log('Output parameters:');
console.log('  - reasoning_effort:', (gptHighResult as any).reasoning_effort);

const gptHighCorrect = (gptHighResult as any).reasoning_effort === 'high';
console.log('✓ Result:', gptHighCorrect ? 'PASS' : 'FAIL');

// Test 3: GPT-OSS 120B - Reasoning Effort (Medium)
console.log('\n3. Testing GPT-OSS 120B with Medium Budget (Reasoning Effort)');
console.log('-'.repeat(70));

const gptMediumParams: any = {
  model: 'nvidia/openai/gpt-oss-120b',
  contents: [
    {
      role: 'user',
      parts: [{ text: 'Moderate complexity task.' }]
    }
  ],
  config: {
    thinkingConfig: {
      includeThoughts: true,
      thinkingBudget: 8192  // 5000-15000, should map to "medium"
    }
  }
};

const gptMediumResult = convertGeminiToOpenAI(gptMediumParams);
console.log('Input thinkingConfig:', gptMediumParams.config.thinkingConfig);
console.log('Output parameters:');
console.log('  - reasoning_effort:', (gptMediumResult as any).reasoning_effort);

const gptMediumCorrect = (gptMediumResult as any).reasoning_effort === 'medium';
console.log('✓ Result:', gptMediumCorrect ? 'PASS' : 'FAIL');

// Test 4: GPT-OSS 120B - Reasoning Effort (Low)
console.log('\n4. Testing GPT-OSS 120B with Low Budget (Reasoning Effort)');
console.log('-'.repeat(70));

const gptLowParams: any = {
  model: 'nvidia/openai/gpt-oss-120b',
  contents: [
    {
      role: 'user',
      parts: [{ text: 'Simple quick task.' }]
    }
  ],
  config: {
    thinkingConfig: {
      includeThoughts: true,
      thinkingBudget: 3000  // < 5000, should map to "low"
    }
  }
};

const gptLowResult = convertGeminiToOpenAI(gptLowParams);
console.log('Input thinkingConfig:', gptLowParams.config.thinkingConfig);
console.log('Output parameters:');
console.log('  - reasoning_effort:', (gptLowResult as any).reasoning_effort);

const gptLowCorrect = (gptLowResult as any).reasoning_effort === 'low';
console.log('✓ Result:', gptLowCorrect ? 'PASS' : 'FAIL');

// Test 5: GPT-5.2 Codex - Responses API Flag
console.log('\n5. Testing GPT-5.2 Codex (Responses API Flag)');
console.log('-'.repeat(70));

const codexParams: any = {
  model: 'azure/openai/gpt-5.2-codex',
  contents: [
    {
      role: 'user',
      parts: [{ text: 'Write a Python function.' }]
    }
  ],
  config: {
    thinkingConfig: {
      includeThoughts: true,
      thinkingBudget: 8192
    }
  }
};

const codexResult = convertGeminiToOpenAI(codexParams);
console.log('Input thinkingConfig:', codexParams.config.thinkingConfig);
console.log('Output parameters:');
console.log('  - _needsResponsesAPI:', (codexResult as any)._needsResponsesAPI);

const codexCorrect = (codexResult as any)._needsResponsesAPI === true;
console.log('✓ Result:', codexCorrect ? 'PASS' : 'FAIL');

// Test 6: Model without thinking config (should not add parameters)
console.log('\n6. Testing Model Without Thinking Config');
console.log('-'.repeat(70));

const noThinkingParams: any = {
  model: 'aws/anthropic/claude-opus-4-5',
  contents: [
    {
      role: 'user',
      parts: [{ text: 'Simple prompt.' }]
    }
  ],
  config: {
    temperature: 0.7,
    maxOutputTokens: 1000
  }
};

const noThinkingResult = convertGeminiToOpenAI(noThinkingParams);
console.log('Input config (no thinkingConfig):', noThinkingParams.config);
console.log('Output parameters:');
console.log('  - thinking:', (noThinkingResult as any).thinking);
console.log('  - reasoning_effort:', (noThinkingResult as any).reasoning_effort);

const noThinkingCorrect =
  !(noThinkingResult as any).thinking &&
  !(noThinkingResult as any).reasoning_effort;
console.log('✓ Result:', noThinkingCorrect ? 'PASS' : 'FAIL');

// Summary
console.log('\n' + '='.repeat(70));
console.log('TEST SUMMARY');
console.log('='.repeat(70));

const allTests = [
  { name: 'Claude Opus 4.5 Extended Thinking', passed: claudeCorrect },
  { name: 'GPT-OSS High Reasoning', passed: gptHighCorrect },
  { name: 'GPT-OSS Medium Reasoning', passed: gptMediumCorrect },
  { name: 'GPT-OSS Low Reasoning', passed: gptLowCorrect },
  { name: 'GPT-5.2 Codex Responses API', passed: codexCorrect },
  { name: 'No Thinking Config', passed: noThinkingCorrect },
];

let passedCount = 0;
for (const test of allTests) {
  const status = test.passed ? '✓ PASS' : '✗ FAIL';
  console.log(`${status}: ${test.name}`);
  if (test.passed) passedCount++;
}

console.log(`\nTotal: ${passedCount}/${allTests.length} tests passed`);

if (passedCount === allTests.length) {
  console.log('\n✓ All tests passed! The reasoning fix is working correctly.');
  process.exit(0);
} else {
  console.log('\n✗ Some tests failed. Please review the implementation.');
  process.exit(1);
}
