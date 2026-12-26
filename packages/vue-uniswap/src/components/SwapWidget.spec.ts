import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { ref } from "vue";

// Keep the real core values (DEFAULT_POOL_CONFIG, lightTheme) but stub the
// network-touching functions.
vi.mock("@uniswap-widget/core", async (importActual) => {
  const actual = await importActual<typeof import("@uniswap-widget/core")>();
  return { ...actual, getQuote: vi.fn(), executeSwap: vi.fn() };
});

import { executeSwap, getQuote, RATE_LIMIT_CONFIG } from "@uniswap-widget/core";
import SwapWidget from "./SwapWidget.vue";
import { WALLET_KEY } from "../wallet/context";
import type { WalletConnection } from "../wallet/types";

function mountWidget(connect = vi.fn()) {
  const connection: WalletConnection = {
    isConnected: ref(false),
    address: ref(undefined),
    getSigner: vi.fn().mockResolvedValue(undefined),
    connect,
  };
  return mount(SwapWidget, {
    global: {
      provide: { [WALLET_KEY as symbol]: connection },
    },
  });
}

describe("SwapWidget.vue", () => {
  it("renders the default token pair and a Connect Wallet button when disconnected", () => {
    const wrapper = mountWidget();
    const text = wrapper.text();
    expect(text).toContain("VIRTUAL");
    expect(text).toContain("SOLACE");
    expect(text).toContain("Connect Wallet");
  });

  it("calls the adapter's connect() when Connect Wallet is clicked", async () => {
    const connect = vi.fn();
    const wrapper = mountWidget(connect);
    await wrapper.get("button").trigger("click");
    expect(connect).toHaveBeenCalled();
  });

  it("disables the sell input while disconnected", () => {
    const wrapper = mountWidget();
    const input = wrapper.get('input[inputmode="decimal"]');
    expect((input.element as HTMLInputElement).disabled).toBe(true);
  });
});

it("invalidates the previous quote and passes current controls to execution", async () => {
  vi.useFakeTimers();
  const wrapper = mount(SwapWidget, {
    props: { slippageBps: 50, approvalMode: "exact" },
    global: {
      provide: { [WALLET_KEY as symbol]: {
        isConnected: ref(true), address: ref("0xUser"), getSigner: async () => ({}), connect: vi.fn(),
      } },
    },
  });
  try {
    vi.mocked(getQuote).mockResolvedValue({ outputAmount: "2", routeInfo: { isDirectRoute: true } });
    vi.mocked(executeSwap).mockResolvedValue("0xhash");
    const input = wrapper.get('input[inputmode="decimal"]');
    await input.setValue("1");
    await vi.advanceTimersByTimeAsync(RATE_LIMIT_CONFIG.QUOTE_DEBOUNCE);
    expect(wrapper.text()).toContain("Minimum received: 1.99");
    await input.setValue("2");
    expect(wrapper.get("button").attributes("disabled")).toBeDefined();
    await input.setValue("");
    await input.setValue("1");
    await vi.advanceTimersByTimeAsync(RATE_LIMIT_CONFIG.QUOTE_DEBOUNCE);
    expect(getQuote).toHaveBeenCalledTimes(2);
    await wrapper.get("button").trigger("click");
    expect(executeSwap).toHaveBeenCalledWith(expect.objectContaining({
      slippageBps: 50, approvalMode: "exact", inputAmount: "1", outputAmount: "2",
    }));
  } finally {
    wrapper.unmount();
    vi.useRealTimers();
  }
});
