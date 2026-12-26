import { watch, type Ref } from "vue";
import type { ethers } from "ethers";
import {
  getQuote,
  RATE_LIMIT_CONFIG,
  type PoolConfig,
} from "@uniswap-widget/core";
import type { WidgetState } from "./state";

/**
 * Vue binding for the core `getQuote`. Owns debounce and abort;
 * the quote logic itself lives in `@uniswap-widget/core`.
 */
export function useQuote(options: {
  state: WidgetState;
  connected?: Ref<boolean>;
  address?: Ref<string | undefined>;
  poolConfig: Ref<PoolConfig>;
  getSigner: () => Promise<ethers.Signer | undefined>;
}) {
  const { state, poolConfig, getSigner } = options;

  watch(
    () => [state.inputAmount, poolConfig.value, options.connected?.value, options.address?.value] as const,
    ([inputAmount, cfg, connected], _, onCleanup) => {
      state.inputToken = cfg.tokenIn;
      state.outputToken = cfg.tokenOut;
      state.outputAmount = "";
      state.routeInfo = undefined;
      state.error = null;
      state.loading = connected !== false && /[1-9]/.test(inputAmount);
      if (!state.loading) return;

      const controller = new AbortController();
      const { signal } = controller;
      const timer = setTimeout(async () => {
        try {
          const signer = await getSigner();
          if (signal.aborted) return;
          if (!signer) throw new Error("Please connect your wallet to get quotes");
          const result = await getQuote({
            signer, inputAmount, signal, poolConfig: cfg,
            inputToken: cfg.tokenIn,
            outputToken: cfg.tokenOut,
          });
          if (!signal.aborted) Object.assign(state, result);
        } catch (error) {
          if (!signal.aborted) {
            state.error = error instanceof Error ? error.message : "Failed to get quote";
          }
        } finally {
          if (!signal.aborted) state.loading = false;
        }
      }, RATE_LIMIT_CONFIG.QUOTE_DEBOUNCE);
      onCleanup(() => {
        clearTimeout(timer);
        controller.abort();
      });
    },
    { immediate: true, flush: "sync", deep: true }
  );
}
