import { test, expect } from "@playwright/test";

const word = value => BigInt(value).toString(16).padStart(64, "0");
const unit = 10n ** 18n;

// Exercise ethers' real ABI encoding, contract calls and result decoding.
async function openWidget(page, port) {
  const calls = [];
  await page.addInitScript(() => {
    window.testSigner = {
      _isSigner: true,
      provider: { waitForTransaction: async () => ({ status: 1 }) },
      getChainId: async () => 8453,
      getAddress: async () => "0x0000000000000000000000000000000000000001",
      sendTransaction: async tx => {
        window.sent = tx.data;
        if (window.confirmSwap) return { hash: "0xmock", wait: async () => ({ status: 1 }) };
        throw Object.assign(new Error("wallet rejected"), { code: 4001 });
      },
    };
  });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (url.pathname !== "/api/base-rpc") return route.continue();
    const { id, method, params } = route.request().postDataJSON();
    let result = "0x2105";
    if (method === "eth_call") {
      const data = params[0].data;
      const selector = data.slice(0, 10);
      calls.push(selector);
      const values = {
        "0x313ce567": word(18), // decimals
        "0xc45a0155": word(11), // factory
        "0xe6a43905": word(12), // pair
        "0x0dfe1681": word("0x0b3e328455c4059eeb9e3f84b5543f74e24e7e1b"),
        "0xd21220a7": word("0x7d6fcB3327D7E17095fA8B0E3513AC7A3564f5E1"),
        "0xdd62ed3e": word(10n * unit), // allowance
      };
      if (selector === "0xd06ca61f") {
        const input = BigInt("0x" + data.slice(10, 74));
        result = "0x" + word(32) + word(2) + word(input) + word(input * 2n);
      } else {
        if (!values[selector]) throw new Error("Unexpected contract read " + selector);
        result = "0x" + values[selector];
      }
    } else if (method !== "eth_chainId") throw new Error("Unexpected RPC " + method);
    await route.fulfill({ json: { id, jsonrpc: "2.0", result } });
  });
  await page.goto(`http://127.0.0.1:${port}/browser.html`);
  return calls;
}

for (const [framework, port] of [["React", 4810], ["Vue", 4811]]) {
  test(framework + " quotes, invalidates and handles wallet cancellation", async ({ page }) => {
    const calls = await openWidget(page, port);
    const input = page.locator("input").first();
    await input.fill("1");
    await expect(page.getByText(/Minimum received: 1.99 /)).toBeVisible({ timeout: 15000 });
    await input.fill("2");
    await expect(page.getByRole("button", { name: /Getting Quote/ })).toBeDisabled();
    await expect(page.getByText(/Minimum received: 3.98 /)).toBeVisible();
    expect(calls.filter(s => s === "0xd06ca61f")).toHaveLength(2);
    await page.getByRole("button", { name: "Swap" }).click();
    await expect(page.getByText("Request cancelled in your wallet.")).toBeVisible();
    await expect(input).toHaveValue("2");
    const sent = await page.evaluate(() => window.sent);
    expect(sent.slice(10, 138)).toBe(word(2n * unit) + word(398n * unit / 100n));
  });

  test(framework + " blocks wrong networks and recovers after switching", async ({ page }) => {
    const calls = await openWidget(page, port);
    const input = page.locator("input").first();
    await input.waitFor();
    await page.evaluate(() => { window.testSigner.getChainId = async () => 1; });
    await input.fill("1");
    await expect(page.getByText(/Switch your wallet to Base/)).toBeVisible();
    expect(calls).toHaveLength(0);
    await page.evaluate(() => { window.testSigner.getChainId = async () => 8453; });
    await page.getByRole("button", { name: "Retry quote" }).click();
    const button = page.getByRole("button", { name: "Swap" });
    await expect(button).toBeEnabled();
    await page.evaluate(() => { window.confirmSwap = true; });
    await button.click();
    await expect(input).toHaveValue("");
    await expect(button).toBeDisabled();
  });
}
