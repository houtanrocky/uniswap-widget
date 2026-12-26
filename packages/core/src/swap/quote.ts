import { ethers } from "ethers";
import { TokenSwapper } from "../libs/trading";
import { assertBasePair, assertBaseWallet, parseAmount } from "./safety";
import type { PoolConfig, TokenInfo } from "../types";

export interface GetQuoteParams {
  signer: ethers.Signer;
  inputToken: TokenInfo;
  outputToken: TokenInfo;
  inputAmount: string;
  poolConfig: PoolConfig;
  /** Optional abort signal so callers can cancel a stale, in-flight quote. */
  signal?: AbortSignal;
}

export interface QuoteResult {
  outputAmount: string;
  routeInfo: {
    isDirectRoute: boolean;
    routeString?: string;
    routeType?: string;
  };
}

/**
 * Framework-agnostic quote fetch.
 *
 * This is the logic that used to live inline in the React `useQuote` hook,
 * lifted out so React, Vue, and any other binding share one implementation.
 * Reactive concerns (debounce, state, abort wiring) stay in the framework layer.
 */
export async function getQuote({
  signer,
  inputToken,
  outputToken,
  inputAmount,
  poolConfig,
  signal,
}: GetQuoteParams): Promise<QuoteResult> {
  signal?.throwIfAborted();
  assertBasePair(inputToken, outputToken);
  assertBasePair(poolConfig.tokenIn, poolConfig.tokenOut);
  if (poolConfig.version !== "V2" ||
      poolConfig.tokenIn.address.toLowerCase() !== inputToken.address.toLowerCase() ||
      poolConfig.tokenOut.address.toLowerCase() !== outputToken.address.toLowerCase()) {
    throw new Error("Select a matching Base V2 token pair");
  }
  const amountInWei = parseAmount(inputAmount, inputToken.decimals);
  await assertBaseWallet(signer);

  const swapper = new TokenSwapper(
    inputToken.address,
    outputToken.address,
    undefined,
    signer
  );

  await swapper.verifyDecimals(inputToken.decimals, outputToken.decimals);
  signal?.throwIfAborted();
  const result = await swapper.getQuote(amountInWei.toString());
  signal?.throwIfAborted();
  if (result.error) throw new Error(`Quote simulation failed: ${result.error}`);

  return {
    outputAmount: result.userAmount,
    routeInfo: {
      isDirectRoute: true,
      routeString: `Direct via ${poolConfig.tokenIn.symbol}/${poolConfig.tokenOut.symbol} Pool`,
      routeType: poolConfig.version,
    },
  };
}
