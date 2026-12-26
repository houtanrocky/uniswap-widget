import { expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { executeSwap, getQuote, RATE_LIMIT_CONFIG } from "@uniswap-widget/core";
import { WalletAdapterProvider } from "../wallet/context";
import SwapWidget from "./SwapWidget";

vi.mock("@uniswap-widget/core", async importActual => ({
  ...await importActual<typeof import("@uniswap-widget/core")>(),
  getQuote: vi.fn(),
  executeSwap: vi.fn(),
}));

it("invalidates old quotes immediately and submits the displayed controls", async () => {
  vi.useFakeTimers();
  try {
    vi.mocked(getQuote).mockResolvedValue({ outputAmount: "2", routeInfo: { isDirectRoute: true } });
    vi.mocked(executeSwap).mockResolvedValue("0xhash");
    render(
      <WalletAdapterProvider adapter={() => ({ isConnected: true, signer: {} as never, connect: vi.fn() })}>
        <SwapWidget slippageBps={50} approvalMode="unlimited" />
      </WalletAdapterProvider>
    );
    const input = screen.getAllByRole("textbox")[0];
    const change = (value: string) => fireEvent.change(input, { target: { value } });
    const tick = async () => {
      await act(async () => { await vi.advanceTimersByTimeAsync(RATE_LIMIT_CONFIG.QUOTE_DEBOUNCE); });
    };
    change("1");
    await tick();
    expect(screen.getByText(/Minimum received: 1.99/)).toBeInTheDocument();
    change("2");
    expect(screen.getByRole("button", { name: /Getting Quote/ })).toBeDisabled();
    change("");
    change("1");
    await tick();
    expect(getQuote).toHaveBeenCalledTimes(2);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Swap" })); });
    expect(executeSwap).toHaveBeenCalledWith(expect.objectContaining({
      slippageBps: 50, approvalMode: "unlimited", inputAmount: "1", outputAmount: "2",
    }));
  } finally {
    vi.useRealTimers();
  }
});
