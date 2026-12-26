import { expect, it, vi } from "vitest";
import { clearRequestCache, getChainConfig, getMultiChainProviders, getProvider, makeProviderRequest } from "./provider";

it("rejects unsupported networks instead of substituting Base", () => {
  expect(() => getProvider(0)).toThrow("Base");
  expect(() => getChainConfig(1)).toThrow("Base");
  expect(() => getMultiChainProviders([1])).toThrow("Base");
});

it("keeps parallel token balances distinct and shares identical reads", async () => {
  const first = vi.fn(async () => "1.25");
  const second = vi.fn(async () => "15000");
  const balances = await Promise.all([
    makeProviderRequest(8453, "tokenA", first),
    makeProviderRequest(8453, "tokenB", second),
    makeProviderRequest(8453, "tokenA", first),
  ]);
  expect(balances).toEqual(["1.25", "15000", "1.25"]);
  expect(first).toHaveBeenCalledOnce();
});

it("does not cache failed reads or restore stale responses after a clear", async () => {
  const read = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("fresh");
  await expect(makeProviderRequest(8453, "balance", read)).rejects.toThrow("offline");
  let finish!: (value: string) => void;
  const old = makeProviderRequest(8453, "balance", () => new Promise<string>(resolve => { finish = resolve; }));
  await Promise.resolve();
  clearRequestCache();
  expect(await makeProviderRequest(8453, "balance", read)).toBe("fresh");
  finish("stale");
  await old;
  expect(await makeProviderRequest(8453, "balance", read)).toBe("fresh");
  expect(read).toHaveBeenCalledTimes(2);
});
