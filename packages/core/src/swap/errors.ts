/** Keep wallet and RPC implementation details out of the widget. */
export function swapErrorMessage(error: unknown, fallback = "Swap failed"): string {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case 4001:
    case "4001":
    case "ACTION_REJECTED":
      return "Request cancelled in your wallet.";
    case "INSUFFICIENT_FUNDS":
      return "Insufficient balance for this transaction and network fees.";
    case "NETWORK_ERROR":
    case "SERVER_ERROR":
    case "TIMEOUT":
      return "Network unavailable. Check your connection and Base network.";
    case "NUMERIC_FAULT":
      return "Check the amount and the number of decimal places.";
    case "CALL_EXCEPTION":
      return "The contract rejected the request. Check the token pair and liquidity.";
    default:
      return error instanceof Error && error.message.length <= 180 && error.message
        ? error.message
        : fallback;
  }
}
