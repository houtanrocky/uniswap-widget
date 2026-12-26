import { describe, it, expect, vi, beforeEach } from "vitest";
import { ethers } from "ethers";
import type { PoolConfig, TokenInfo } from "../types";

// Mock the trading layer so getQuote's orchestration is tested in isolation.
const { quote, ctor } = vi.hoisted(() => ({ quote: vi.fn(), ctor: vi.fn() }));

vi.mock("../libs/trading", () => ({
  TokenSwapper: vi.fn().mockImplementation((...args: unknown[]) => {
    ctor(...args);
    return { getQuote: quote, verifyDecimals: vi.fn() };
  }),
}));

import { getQuote } from "./quote";

const tokenIn: TokenInfo = {
  chainId: 8453,
  address: "0x0b3e328455c4059eeb9e3f84b5543f74e24e7e1b",
  decimals: 18,
  symbol: "VIRTUAL",
  name: "Virtual Protocol",
  logoURI: "",
};
const tokenOut: TokenInfo = {
  chainId: 8453,
  address: "0x7d6fcB3327D7E17095fA8B0E3513AC7A3564f5E1",
  decimals: 6,
  symbol: "SOLACE",
  name: "Solace",
  logoURI: "",
};
const poolConfig: PoolConfig = {
  tokenIn,
  tokenOut,
  poolAddress: "0x912567c105A172777e56411DD0AA4Acc10e628a9",
  version: "V2",
};
const signer = { provider: {}, getChainId: async () => 8453 } as unknown as ethers.Signer;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getQuote", () => {
  it("returns the formatted output amount and direct route info", async () => {
    quote.mockResolvedValue({ userAmount: "2.5" });
    const result = await getQuote({
      signer,
      inputToken: tokenIn,
      outputToken: tokenOut,
      inputAmount: "1.000000000000000001",
      poolConfig,
    });

    expect(quote).toHaveBeenCalledWith("1000000000000000001");
    expect(result.outputAmount).toBe("2.5");
    expect(result.routeInfo).toEqual({
      isDirectRoute: true,
      routeString: "Direct via VIRTUAL/SOLACE Pool",
      routeType: "V2",
    });
    // TokenSwapper built with the right token addresses + signer
    expect(ctor).toHaveBeenCalledWith(
      tokenIn.address,
      tokenOut.address,
      undefined,
      signer
    );
  });

  it("reports router quote errors", async () => {
    quote.mockResolvedValue({ error: "Insufficient liquidity" });
    await expect(
      getQuote({
        signer,
        inputToken: tokenIn,
        outputToken: tokenOut,
        inputAmount: "1",
        poolConfig,
      })
    ).rejects.toThrow("Quote simulation failed: Insufficient liquidity");
  });

  it("bails out (without quoting) when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      getQuote({
        signer,
        inputToken: tokenIn,
        outputToken: tokenOut,
        inputAmount: "1",
        poolConfig,
        signal: controller.signal,
      })
    ).rejects.toThrow();
    expect(quote).not.toHaveBeenCalled();
  });
});

it("shares simultaneous reads while keeping cancellation local and prices fresh", async () => {
  const request = { signer, inputToken: tokenIn, outputToken: tokenOut, inputAmount: "1", poolConfig };
  const controller = new AbortController();
  quote.mockImplementationOnce(async () => {
    controller.abort();
    return { userAmount: "2" };
  });
  const cancelled = getQuote({ ...request, signal: controller.signal });
  const live = getQuote(request);
  await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
  await expect(live).resolves.toMatchObject({ outputAmount: "2" });
  expect(quote).toHaveBeenCalledOnce();
  quote.mockResolvedValueOnce({ userAmount: "3" });
  await expect(getQuote(request)).resolves.toMatchObject({ outputAmount: "3" });
  expect(quote).toHaveBeenCalledTimes(2);
});

it("evicts stalled RPC reads so a later quote can recover", async () => {
  vi.useFakeTimers();
  try {
    const request = { signer, inputToken: tokenIn, outputToken: tokenOut, inputAmount: "7", poolConfig };
    quote.mockReturnValueOnce(new Promise(() => {}));
    const failed = expect(getQuote(request)).rejects.toThrow("timed out");
    await vi.runAllTimersAsync();
    await failed;
    quote.mockResolvedValueOnce({ userAmount: "12" });
    await expect(getQuote(request)).resolves.toMatchObject({ outputAmount: "12" });
  } finally {
    vi.useRealTimers();
  }
});
