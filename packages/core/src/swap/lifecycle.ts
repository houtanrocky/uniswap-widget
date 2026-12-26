import type { ethers } from "ethers";
import { RATE_LIMIT_CONFIG } from "../config/rateLimit";
import type { PoolConfig, SwapState } from "../types";
import { swapErrorMessage } from "./errors";
import { getQuote } from "./quote";

type QuoteUpdate = Pick<SwapState, "outputAmount" | "routeInfo" | "error" | "loading">;

interface QuoteRequest {
  inputAmount: string;
  poolConfig: PoolConfig;
  connected: boolean;
  getSigner: () => ethers.Signer | undefined | Promise<ethers.Signer | undefined>;
  update: (next: QuoteUpdate) => void;
  quote?: typeof getQuote;
}

/** Start one quote lifecycle. Run the returned cleanup before replacing it. */
export function scheduleQuote({
  inputAmount, poolConfig, connected, getSigner, update, quote = getQuote,
}: QuoteRequest): () => void {
  const empty = { outputAmount: "", routeInfo: undefined, error: null, loading: false };
  const active = connected && /[1-9]/.test(inputAmount);
  update({ ...empty, loading: active });
  if (!active) return () => {};

  const controller = new AbortController();
  const { signal } = controller;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timer = setTimeout(async () => {
    timeout = setTimeout(() => {
      controller.abort();
      update({ ...empty, error: "Quote timed out. Try again." });
    }, RATE_LIMIT_CONFIG.QUOTE_TIMEOUT);
    try {
      const signer = await getSigner();
      if (signal.aborted) return;
      if (!signer) throw new Error("Please connect your wallet to get quotes");
      const result = await quote({
        signer, inputAmount, signal, poolConfig,
        inputToken: poolConfig.tokenIn,
        outputToken: poolConfig.tokenOut,
      });
      if (!signal.aborted) update({ ...empty, ...result });
    } catch (error) {
      if (!signal.aborted) {
        update({ ...empty, error: swapErrorMessage(error, "Failed to get quote") });
      }
    } finally {
      clearTimeout(timeout);
    }
  }, RATE_LIMIT_CONFIG.QUOTE_DEBOUNCE);

  return () => {
    clearTimeout(timer);
    clearTimeout(timeout);
    controller.abort();
  };
}
