import { useEffect, useReducer } from "react";
import { ethers } from "ethers";
import {
  getQuote,
  scheduleQuote,
  type SwapState,
  type PoolConfig,
} from "@uniswap-widget/core";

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
  const [attempt, retry] = useReducer((count: number) => count + 1, 0);
  useEffect(() => scheduleQuote({
    connected: !!signer,
    getSigner: () => signer,
    quote: getQuote,
    inputAmount: state.inputAmount,
    poolConfig,
    update: next => setState(prev => ({
      ...prev, ...next,
      inputToken: poolConfig.tokenIn,
      outputToken: poolConfig.tokenOut,
    })),
  }), [state.inputAmount, poolConfig, signer, setState, attempt]);
  return retry;
}
