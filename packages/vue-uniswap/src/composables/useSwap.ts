import { ref } from "vue";
import type { ethers } from "ethers";
import { executeSwap, type SwapControls } from "@uniswap-widget/core";
import type { WidgetState } from "./state";

/**
 * Vue binding for the core `executeSwap`. Manages the swapping/error state; the
 * swap itself (approve, send, wait, callback) lives in `@uniswap-widget/core`.
 */
export function useSwap(options: {
  state: WidgetState;
  controls?: SwapControls;
  getSigner: () => Promise<ethers.Signer | undefined>;
  onSwap?: (inputAmount: string, outputAmount: string) => Promise<void> | void;
}) {
  const { state, getSigner, onSwap } = options;
  const isSwapping = ref(false);

  async function swap() {
    if (isSwapping.value || state.loading) return;
    isSwapping.value = true;
    try {
      const { inputAmount, outputAmount, inputToken, outputToken } = state;
      const { slippageBps, approvalMode } = options.controls ?? {};
      const signer = await getSigner();
      if (!signer) throw new Error("Please connect your wallet");
      if (!inputToken || !outputToken) throw new Error("Tokens not initialized");
      if (!outputAmount || state.loading || state.outputAmount !== outputAmount ||
          state.inputAmount !== inputAmount || inputToken !== state.inputToken ||
          outputToken !== state.outputToken) return;

      await executeSwap({
        signer, inputToken, outputToken, inputAmount, outputAmount,
        slippageBps, approvalMode, onSwap,
      });

      state.inputAmount = "";
      state.outputAmount = "";
    } catch (error) {
      state.error = error instanceof Error ? error.message : "Swap failed";
    } finally {
      isSwapping.value = false;
    }
  }

  return { swap, isSwapping };
}
