import { useEffect } from "react";
import { ethers } from "ethers";
import {
  getQuote,
  RATE_LIMIT_CONFIG,
  type SwapState,
  type PoolConfig,
} from "@uniswap-widget/core";

/**
 * React binding for the core `getQuote`. Owns the reactive concerns  debounce, abort, and state writes  while the actual quote logic lives
 * in `@uniswap-widget/core`.
 */
export default function useQuote({
  signer,
  state,
  setState,
  poolConfig,
}: {
  signer?: ethers.Signer;
  state: SwapState;
  setState: React.Dispatch<React.SetStateAction<SwapState>>;
  poolConfig: PoolConfig;
}) {
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const inputAmount = state.inputAmount;
    const active = !!signer && /[1-9]/.test(inputAmount);
    setState(prev => ({
      ...prev,
      inputToken: poolConfig.tokenIn,
      outputToken: poolConfig.tokenOut,
      outputAmount: "",
      routeInfo: undefined,
      loading: active,
      error: signer ? null : "Please connect your wallet",
    }));
    if (!active || !signer) return;

    const timer = setTimeout(async () => {
      try {
        const result = await getQuote({
          signer, inputAmount, poolConfig, signal,
          inputToken: poolConfig.tokenIn,
          outputToken: poolConfig.tokenOut,
        });
        if (!signal.aborted) {
          setState(prev => ({ ...prev, ...result, loading: false }));
        }
      } catch (error) {
        if (!signal.aborted) {
          setState(prev => ({
            ...prev, loading: false,
            error: error instanceof Error ? error.message : "Failed to get quote",
          }));
        }
      }
    }, RATE_LIMIT_CONFIG.QUOTE_DEBOUNCE);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [state.inputAmount, poolConfig, signer, setState]);
}
