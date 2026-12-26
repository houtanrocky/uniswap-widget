import { ethers } from "ethers";
import { TokenSwapper } from "../libs/trading";
import type { TokenInfo } from "../types";

import { assertBasePair, assertBaseWallet, confirmTransaction, minimumOutput, parseAmount, type SwapControls } from "./safety";

export interface ExecuteSwapParams extends SwapControls {
  signer: ethers.Signer;
  inputToken: TokenInfo;
  outputToken: TokenInfo;
  inputAmount: string;
  outputAmount: string;
  /** Optional callback fired after a successful receipt, with the original quoted amounts. */
  onSwap?: (inputAmount: string, outputAmount: string) => Promise<void> | void;
}

/**
 * Framework-agnostic swap execution.
 *
 * Builds a {@link TokenSwapper}, sends the swap, waits for the transaction to be
 * mined, then invokes the optional `onSwap` callback. Lifted out of the React
 * `useSwap` hook so every framework binding shares one implementation.
 *
 * @returns the swap transaction hash.
 */
export async function executeSwap({
  signer,
  inputToken,
  outputToken,
  inputAmount,
  outputAmount,
  onSwap,
  slippageBps,
  approvalMode,
}: ExecuteSwapParams): Promise<string> {
  assertBasePair(inputToken, outputToken);
  const amountIn = parseAmount(inputAmount, inputToken.decimals);
  const minimum = minimumOutput(outputAmount, outputToken.decimals, slippageBps);
  const provider = signer.provider;
  if (!provider) throw new Error("Provider not found");
  await assertBaseWallet(signer);

  const swapper = new TokenSwapper(
    inputToken.address,
    outputToken.address,
    undefined,
    signer
  );

  const signerAddress = await swapper.getSignerAddress();
  await swapper.verifyDecimals(inputToken.decimals, outputToken.decimals);
  const txHash = await swapper.executeSwap(amountIn, minimum, signerAddress, undefined, approvalMode);
  await confirmTransaction(provider, txHash, "Swap");

  if (onSwap) {
    try {
      await onSwap(inputAmount, outputAmount);
    } catch (error) {
      // A host callback cannot change an already confirmed transaction.
      console.error("Swap confirmed, but onSwap failed", txHash, error);
    }
  }

  return txHash;
}
