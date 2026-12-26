import { RATE_LIMIT_CONFIG } from "../config/rateLimit";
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

// Share simultaneous reads only. A settled price is never reused. Each caller
// independently checks its signer, token pair and cancellation signal.
const pendingQuotes = new Map<string, Promise<string>>();

/** Fetch one direct V2 quote. UI adapters use scheduleQuote for cancellation and timeouts. */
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

  signal?.throwIfAborted();
  const key = JSON.stringify([
    inputToken.address.toLowerCase(), inputToken.decimals,
    outputToken.address.toLowerCase(), outputToken.decimals, amountInWei.toString(),
  ]);
  let pending = pendingQuotes.get(key);
  if (!pending) {
    const swapper = new TokenSwapper(inputToken.address, outputToken.address, undefined, signer);
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Quote timed out. Try again.")), RATE_LIMIT_CONFIG.QUOTE_TIMEOUT);
    });
    const read = async () => {
      await swapper.verifyDecimals(inputToken.decimals, outputToken.decimals);
      const result = await swapper.getQuote(amountInWei.toString());
      if (result.error) throw new Error(`Quote simulation failed: ${result.error}`);
      return result.userAmount;
    };
    pending = Promise.race([read(), timeout]).finally(() => {
      clearTimeout(timer);
      if (pendingQuotes.get(key) === pending) pendingQuotes.delete(key);
    });
    pendingQuotes.set(key, pending);
  }

  const outputAmount = await pending;
  signal?.throwIfAborted();
  return {
    outputAmount,
    routeInfo: {
      isDirectRoute: true,
      routeString: `Direct via ${poolConfig.tokenIn.symbol}/${poolConfig.tokenOut.symbol} Pool`,
      routeType: poolConfig.version,
    },
  };
}
