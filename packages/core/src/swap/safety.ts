import { ethers } from "ethers";
import type { TokenInfo } from "../types";
import { fromReadableAmount } from "../utils/conversion";

export interface SwapControls {
  /** Integer basis points, 0 to 9999. Defaults to zero. */
  slippageBps?: number;
  /** Applies when a new allowance is needed. Defaults to exact. */
  approvalMode?: "exact" | "unlimited";
}

export const BASE_CHAIN_ID = 8453;

export function assertBasePair(input: TokenInfo, output: TokenInfo) {
  if (input.chainId !== BASE_CHAIN_ID || output.chainId !== BASE_CHAIN_ID) {
    throw new Error("Both tokens must be on Base (8453)");
  }
  if (input.address.toLowerCase() === output.address.toLowerCase()) {
    throw new Error("Select two different tokens");
  }
}

export async function assertBaseWallet(signer: ethers.Signer) {
  if (!signer.provider) throw new Error("Provider not found");
  if (await signer.getChainId() !== BASE_CHAIN_ID) {
    throw new Error("Switch your wallet to Base (8453)");
  }
}

export function parseAmount(value: string, decimals: number) {
  if (!/^\d*\.?\d*$/.test(value) || !/\d/.test(value)) {
    throw new Error("Enter a decimal token amount");
  }
  const amount = fromReadableAmount(value, decimals);
  if (amount.lte(0) || amount.gt(ethers.constants.MaxUint256)) {
    throw new Error("Amount must be positive and fit in uint256");
  }
  return amount;
}

export function minimumOutput(output: string, decimals: number, slippageBps = 0) {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps >= 10000) {
    throw new Error("Slippage must be between 0 and 9999 basis points");
  }
  const minimum = parseAmount(output, decimals).mul(10000 - slippageBps).div(10000);
  if (minimum.isZero()) throw new Error("Minimum output rounds to zero");
  return minimum;
}

export function swapSummary(output: string, token: TokenInfo, controls: SwapControls) {
  const { slippageBps = 0, approvalMode = "exact" } = controls;
  try {
    const minimum = minimumOutput(output, token.decimals, slippageBps);
    return {
      minimum: ethers.utils.formatUnits(minimum, token.decimals),
      slippage: slippageBps / 100,
      approvalMode,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Invalid swap settings" };
  }
}

export async function confirmTransaction(
  provider: ethers.providers.Provider,
  hash: string,
  action: "Approval" | "Swap"
) {
  const receipt = await provider.waitForTransaction(hash, 1, 180_000).catch(() => {
    throw new Error(`${action} confirmation pending. Check ${hash} on Base before retrying.`);
  });
  if (receipt?.status !== 1) {
    throw new Error(`${action} ${receipt?.status === 0 ? "reverted" : "could not be confirmed"} (${hash})`);
  }
}
