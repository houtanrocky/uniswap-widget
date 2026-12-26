import { ref, watch, type Ref } from "vue";
import type { ethers } from "ethers";
import {
  getQuote,
  scheduleQuote,
  type PoolConfig,
} from "@uniswap-widget/core";
import type { WidgetState } from "./state";

export function useQuote(options: {
  state: WidgetState;
  connected?: Ref<boolean>;
  address?: Ref<string | undefined>;
  poolConfig: Ref<PoolConfig>;
  getSigner: () => Promise<ethers.Signer | undefined>;
}) {
  const { state, poolConfig, getSigner } = options;

  const attempt = ref(0);
  watch(
    () => [state.inputAmount, poolConfig.value, options.connected?.value, options.address?.value, attempt.value] as const,
    ([inputAmount, cfg, connected], _, onCleanup) => {
      state.inputToken = cfg.tokenIn;
      state.outputToken = cfg.tokenOut;
      onCleanup(scheduleQuote({
        connected: connected !== false,
        getSigner,
        quote: getQuote,
        inputAmount,
        poolConfig: cfg,
        update: next => Object.assign(state, next),
      }));
    },
    { immediate: true, flush: "sync", deep: true }
  );
  return () => { attempt.value++; };
}
