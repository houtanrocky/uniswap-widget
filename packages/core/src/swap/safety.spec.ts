import { beforeEach, describe, expect, it, vi } from "vitest";
import { ethers } from "ethers";
import { executeSwap } from "./execute";
import { getQuote } from "./quote";
import { minimumOutput, swapSummary } from "./safety";
import { DEFAULT_POOL_CONFIG } from "../config/tokens";
import { TokenSwapper } from "../libs/trading";

const mocks = vi.hoisted(() => ({
  contract: vi.fn(),
  getNetwork: vi.fn(),
  approvalReceipt: vi.fn(),
}));
vi.mock("ethers", async (importActual) => {
  const actual = await importActual<typeof import("ethers")>();
  return { ...actual, ethers: { ...actual.ethers, Contract: mocks.contract } };
});
vi.mock("../libs/provider", () => ({
  getProvider: () => ({ getNetwork: mocks.getNetwork, waitForTransaction: mocks.approvalReceipt }),
}));

const inputToken = { ...DEFAULT_POOL_CONFIG.tokenIn, decimals: 6 };
const outputToken = { ...DEFAULT_POOL_CONFIG.tokenOut, address: "0x0000000000000000000000000000000000000002" };
const poolConfig = { ...DEFAULT_POOL_CONFIG, tokenIn: inputToken, tokenOut: outputToken };
const getChainId = vi.fn();
const waitForTransaction = vi.fn();
const signer = {
  provider: { waitForTransaction }, getChainId, getAddress: async () => "0xUser",
} as unknown as ethers.Signer;
const approve = vi.fn();
const allowance = vi.fn();
const send = vi.fn();
const onSwap = vi.fn();
const getAmountsOut = vi.fn();
const params = { signer, inputToken, outputToken, inputAmount: "2.5", outputAmount: "1.000000000000000001", onSwap };

beforeEach(() => {
  vi.resetAllMocks();
  getChainId.mockResolvedValue(8453);
  mocks.getNetwork.mockResolvedValue({ chainId: 8453 });
  mocks.approvalReceipt.mockResolvedValue({ status: 1 });
  waitForTransaction.mockResolvedValue({ status: 1 });
  allowance.mockResolvedValue(ethers.constants.Zero);
  approve.mockResolvedValue({ hash: "0xapproval" });
  send.mockResolvedValue({ hash: "0xswap" });
  mocks.contract.mockImplementation((address: string) => ({
    address, approve, allowance, swapExactTokensForTokens: send,
    decimals: async () => address.toLowerCase() === inputToken.address ? 6 : 18,
    factory: async () => "factory",
    getPair: async () => "pair",
    getReserves: async () => [ethers.constants.One, ethers.constants.One],
    token0: async () => inputToken.address,
    token1: async () => outputToken.address,
    callStatic: { getAmountsOut },
  }));
});

describe("Base V2 swap pipeline", () => {
  it("uses one router quote and exact integer amounts through execution", async () => {
    getAmountsOut.mockResolvedValue([ethers.BigNumber.from(2500000), ethers.utils.parseEther(params.outputAmount)]);
    const quote = await getQuote({ ...params, poolConfig });
    expect(quote.outputAmount).toBe(params.outputAmount);
    expect(getAmountsOut).toHaveBeenCalledTimes(1);

    await executeSwap({ ...params, outputAmount: quote.outputAmount });
    expect(approve.mock.calls[0][1].toString()).toBe("2500000");
    expect(send.mock.calls[0][0]).toEqual(getAmountsOut.mock.calls[0][0]);
    expect(send.mock.calls[0][1].toString()).toBe("1000000000000000001");
    expect(onSwap).toHaveBeenCalledOnce();
  });

  it("applies the displayed minimum and only uses unlimited approval on request", async () => {
    const controls = { slippageBps: 50, approvalMode: "unlimited" as const };
    await executeSwap({ ...params, ...controls });
    expect(approve.mock.calls[0][1]).toEqual(ethers.constants.MaxUint256);
    expect(send.mock.calls[0][1].toString()).toBe("995000000000000000");
    expect(swapSummary(params.outputAmount, outputToken, controls).minimum).toBe("0.995");
    expect(minimumOutput("2.5", 6, 50).toString()).toBe("2487500");
  });

  it("handles mixed decimals for direct TokenSwapper calls and reuses allowance", async () => {
    allowance.mockResolvedValue(ethers.BigNumber.from(2500000));
    const swapper = new TokenSwapper(inputToken.address, outputToken.address, undefined, signer);
    await swapper.executeSwap("2.5", "0.000000000000000001", "0xUser");
    expect(approve).not.toHaveBeenCalled();
    expect(send.mock.calls[0][0].toString()).toBe("2500000");
    expect(send.mock.calls[0][1].toString()).toBe("1");
  });

  it.each([-1, 0.1, 10000, NaN])("rejects unsafe slippage %s", async slippageBps => {
    await expect(executeSwap({ ...params, slippageBps })).rejects.toThrow("Slippage");
    expect(approve).not.toHaveBeenCalled();
  });

  it("rejects precision loss, zero minimum and incorrect metadata before writes", async () => {
    await expect(executeSwap({ ...params, inputAmount: "0.0000001" })).rejects.toThrow();
    await expect(executeSwap({ ...params, outputAmount: "0.000000000000000001", slippageBps: 1 })).rejects.toThrow("zero");
    await expect(executeSwap({ ...params, inputToken: { ...inputToken, decimals: 18 } })).rejects.toThrow("decimals");
    expect(approve).not.toHaveBeenCalled();
  });

  it("blocks mismatched tokens, signer and RPC", async () => {
    await expect(executeSwap({ ...params, inputToken: { ...inputToken, chainId: 1 } })).rejects.toThrow("Base");
    getChainId.mockResolvedValue(1);
    await expect(getQuote({ ...params, poolConfig })).rejects.toThrow("Base");
    await expect(executeSwap(params)).rejects.toThrow("Base");
    getChainId.mockResolvedValue(8453);
    mocks.getNetwork.mockResolvedValue({ chainId: 1 });
    await expect(executeSwap(params)).rejects.toThrow("Base");
    expect(approve).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("stops if the wallet switches during approval", async () => {
    mocks.approvalReceipt.mockImplementation(async () => {
      getChainId.mockResolvedValue(1);
      return { status: 1 };
    });
    await expect(executeSwap(params)).rejects.toThrow("Base");
    expect(send).not.toHaveBeenCalled();
  });

  it.each([{ status: 0 }, {}, null])("fails closed on approval receipt %j", async receipt => {
    mocks.approvalReceipt.mockResolvedValue(receipt);
    await expect(executeSwap(params)).rejects.toThrow("Approval");
    expect(send).not.toHaveBeenCalled();
    expect(onSwap).not.toHaveBeenCalled();
  });

  it.each([{ status: 0 }, {}, null])("fails closed on swap receipt %j", async receipt => {
    waitForTransaction.mockResolvedValue(receipt);
    await expect(executeSwap(params)).rejects.toThrow("Swap");
    expect(onSwap).not.toHaveBeenCalled();
  });
});

it("reports an uncertain confirmation with its hash and never resends", async () => {
  waitForTransaction.mockRejectedValue(new Error("offline"));
  await expect(executeSwap(params)).rejects.toThrow(/Check 0xswap on Base before retrying/);
  expect(send).toHaveBeenCalledOnce();
  expect(onSwap).not.toHaveBeenCalled();
});

it("keeps a confirmed swap successful even when the host callback fails", async () => {
  const report = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    onSwap.mockRejectedValue(new Error("callback failure"));
    await expect(executeSwap(params)).resolves.toBe("0xswap");
    expect(report).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledOnce();
  } finally {
    report.mockRestore();
  }
});
