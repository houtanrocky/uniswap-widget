import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ethers } from "ethers";
import { DEFAULT_POOL_CONFIG } from "../config/tokens";
import { RATE_LIMIT_CONFIG } from "../config/rateLimit";
import { scheduleQuote } from "./lifecycle";

const { QUOTE_DEBOUNCE, QUOTE_TIMEOUT } = RATE_LIMIT_CONFIG;
const signer = {} as ethers.Signer;
const result = { outputAmount: "2", routeInfo: { isDirectRoute: true } };
const update = vi.fn();
const quote = vi.fn();
const request = {
  inputAmount: "1", poolConfig: DEFAULT_POOL_CONFIG, connected: true,
  getSigner: () => signer, quote, update,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  quote.mockResolvedValue(result);
});
afterEach(() => { vi.useRealTimers(); });

it("debounces edits and clears the previous amount and route synchronously", async () => {
  const cancel = scheduleQuote(request);
  cancel();
  scheduleQuote({ ...request, inputAmount: "3" });
  expect(update).toHaveBeenLastCalledWith({
    outputAmount: "", routeInfo: undefined, error: null, loading: true,
  });
  await vi.advanceTimersByTimeAsync(QUOTE_DEBOUNCE);
  expect(quote).toHaveBeenCalledOnce();
  expect(quote).toHaveBeenCalledWith(expect.objectContaining({ inputAmount: "3" }));
  expect(update).toHaveBeenLastCalledWith({ ...result, error: null, loading: false });
});

it("ignores a signer resolved after cleanup", async () => {
  let resolve!: (value: ethers.Signer) => void;
  const waiting = new Promise<ethers.Signer>(done => { resolve = done; });
  const cancel = scheduleQuote({ ...request, getSigner: () => waiting });
  await vi.advanceTimersByTimeAsync(QUOTE_DEBOUNCE);
  cancel();
  resolve(signer);
  await vi.runAllTimersAsync();
  expect(quote).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledOnce();
});

it("discards late results after timeout and allows a retry of the same amount", async () => {
  let finish!: (value: typeof result) => void;
  quote.mockReturnValueOnce(new Promise(done => { finish = done; }));
  scheduleQuote(request);
  await vi.advanceTimersByTimeAsync(QUOTE_DEBOUNCE + QUOTE_TIMEOUT);
  expect(quote.mock.calls[0][0].signal.aborted).toBe(true);
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({
    error: "Quote timed out. Try again.", loading: false,
  }));
  scheduleQuote(request);
  await vi.advanceTimersByTimeAsync(QUOTE_DEBOUNCE);
  finish({ ...result, outputAmount: "old" });
  await vi.runAllTimersAsync();
  expect(update).toHaveBeenLastCalledWith({ ...result, error: null, loading: false });
});

it("normalizes signer errors and never requests a quote while disconnected", async () => {
  scheduleQuote({ ...request, getSigner: async () => { throw { code: 4001 }; } });
  await vi.advanceTimersByTimeAsync(QUOTE_DEBOUNCE);
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({
    error: "Request cancelled in your wallet.", loading: false,
  }));
  scheduleQuote({ ...request, connected: false });
  await vi.runAllTimersAsync();
  expect(quote).not.toHaveBeenCalled();
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ error: null, loading: false }));
});
