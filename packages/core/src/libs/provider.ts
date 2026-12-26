import { ethers } from "ethers";
import {
  getChainRateLimitSettings,
  RATE_LIMIT_CONFIG,
} from "../config/rateLimit";

// Base chain configuration (8453)
const BASE_CHAIN_CONFIG = {
  chainId: 8453,
  name: "Base",
  rpcUrl: "/api/base-rpc", // Use proxy to bypass CORS
  throttleLimit: 3,
  minInterval: 2000, // 2 seconds between requests
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
};

// Provider cache
const providerCache = new Map<number, ethers.providers.JsonRpcProvider>();

// Rate limiting to prevent excessive API calls
const requestCache = new Map<string, { result: unknown; timestamp: number }>();
const requestQueue = new Map<string, Promise<unknown>>();

/**
 * Debounced request handler to prevent duplicate API calls
 */
function debouncedRequest<T>(
  chainId: number,
  requestKey: string,
  requestFn: () => Promise<T>
): Promise<T> {
  const cacheKey = `${chainId}-${requestKey}`;
  const cached = requestCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.timestamp < RATE_LIMIT_CONFIG.CACHE_DURATION) {
    return Promise.resolve(cached.result as T);
  }

  const pending = requestQueue.get(cacheKey);
  if (pending) return pending as Promise<T>;

  // Clear expired entries even when the next request has a different key.
  for (const [key, entry] of requestCache) {
    if (now - entry.timestamp >= RATE_LIMIT_CONFIG.CACHE_DURATION) requestCache.delete(key);
  }

  const promise = Promise.resolve().then(requestFn).then(result => {
    if (requestQueue.get(cacheKey) === promise) {
      requestCache.set(cacheKey, { result, timestamp: Date.now() });
    }
    return result;
  }).finally(() => {
    // A clear followed by a new read must not be undone by an older response.
    if (requestQueue.get(cacheKey) === promise) requestQueue.delete(cacheKey);
  });
  requestQueue.set(cacheKey, promise);
  return promise;
}

/**
 * Get provider for Base chain only
 * @param chainId - Defaults to Base. Unsupported networks throw.
 * @returns ethers provider for Base chain
 */
export function getProvider(
  chainId?: number
): ethers.providers.JsonRpcProvider {
  const targetChainId = getChainConfig(chainId ?? BASE_CHAIN_CONFIG.chainId).chainId;

  // Check if provider is already cached
  if (providerCache.has(targetChainId)) {
    return providerCache.get(targetChainId)!;
  }

  // Get chain-specific rate limit settings
  const chainSettings = getChainRateLimitSettings();

  // Create new provider with connection limits
  const provider = new ethers.providers.JsonRpcProvider({
    url: BASE_CHAIN_CONFIG.rpcUrl,
    throttleLimit: chainSettings.THROTTLE_LIMIT,
  });

  // Cache the provider
  providerCache.set(targetChainId, provider);

  return provider;
}

/**
 * Resolve providers only for supported chains
 * @param chainIds - Array of chain IDs
 * @returns Map of chainId to Base provider
 */
export function getMultiChainProviders(
  chainIds: number[]
): Map<number, ethers.providers.JsonRpcProvider> {
  const providers = new Map<number, ethers.providers.JsonRpcProvider>();

  for (const chainId of chainIds) {
    providers.set(chainId, getProvider(chainId));
  }

  return providers;
}

/**
 * Get supported chain IDs (only Base)
 */
export function getSupportedChainIds(): number[] {
  return [BASE_CHAIN_CONFIG.chainId];
}

/**
 * Get chain configuration (only Base)
 */
export function getChainConfig(chainId: number) {
  if (chainId !== BASE_CHAIN_CONFIG.chainId) {
    throw new Error(`Unsupported chain ${chainId}. Select Base (8453)`);
  }
  return BASE_CHAIN_CONFIG;
}

/**
 * Check if a chain is supported (only Base)
 */
export function isSupportedChain(chainId: number): boolean {
  return chainId === BASE_CHAIN_CONFIG.chainId;
}

/**
 * Clear request cache (useful for testing or manual refresh)
 */
export function clearRequestCache(): void {
  requestCache.clear();
  requestQueue.clear();
}

/**
 * Wrapper for provider requests with rate limiting
 */
export async function makeProviderRequest<T>(
  chainId: number,
  requestKey: string,
  requestFn: (provider: ethers.providers.JsonRpcProvider) => Promise<T>
): Promise<T> {
  const provider = getProvider(chainId);

  return debouncedRequest(chainId, requestKey, () => requestFn(provider));
}
