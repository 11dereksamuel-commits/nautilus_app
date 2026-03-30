/**
 * Utility to estimate the number of tokens in a given text prompt.
 * 
 * For a simple heuristic without heavy dependencies (like tiktoken), 
 * a standard English/Spanish token is roughly 4 characters.
 * 
 * @param text The text to estimate tokens for
 * @param charsPerToken The average number of characters per token (default is 4)
 * @returns The estimated number of tokens
 */
export function estimateTokenCount(text: string, charsPerToken: number = 4): number {
  if (!text) return 0;
  // A simple heuristic based on character count. Advanced versions could use a real tokenizer.
  return Math.ceil(text.length / charsPerToken);
}
