// The example reads Base through this endpoint. Only wallets submit writes.
const reads = new Set([
  "eth_chainId", "eth_blockNumber", "eth_call", "eth_getBalance",
  "eth_getTransactionReceipt", "eth_getTransactionByHash", "eth_getCode",
  "eth_getBlockByNumber", "net_version",
]);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  if (!reads.has(req.body?.method)) return res.status(400).json({ error: "Unsupported RPC method" });
  try {
    const upstream = await fetch(process.env.BASE_RPC_URL || "https://base-pokt.nodies.app", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout(10000),
    });
    return res.status(upstream.status).json(await upstream.json());
  } catch {
    return res.status(502).json({ error: "Base RPC unavailable" });
  }
}
