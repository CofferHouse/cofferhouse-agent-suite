import { pathToFileURL } from "node:url";

const network = "eip155:5042002";
const rpc = "https://rpc.testnet.arc.io";
const endpoint = "https://gateway-api-testnet.circle.com/v1/x402/transfers";
const address = /^0x[0-9a-f]{40}$/i;
const hash = /^0x[0-9a-f]{64}$/i;

async function readChainReceipt(txHash, fetcher) {
  const response = await fetcher(rpc, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify([
      { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] },
      { jsonrpc: "2.0", id: 2, method: "eth_getTransactionReceipt", params: [txHash] }
    ]),
    redirect: "error",
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`Arc Testnet lookup returned HTTP ${response.status}`);
  const results = await response.json();
  if (!Array.isArray(results) || results.find(item => item?.id === 1)?.result !== "0x4cef52") {
    throw new Error("Unexpected chain in Arc Testnet RPC response");
  }
  const receipt = results.find(item => item?.id === 2);
  if (!receipt || receipt.error || !("result" in receipt)) throw new Error("Arc Testnet receipt lookup failed");
  if (receipt.result === null) return null;
  const { transactionHash, blockNumber, status } = receipt.result;
  if (transactionHash?.toLowerCase() !== txHash.toLowerCase() ||
      typeof blockNumber !== "string" || !/^0x[0-9a-f]+$/i.test(blockNumber) ||
      !["0x0", "0x1"].includes(status)) throw new Error("Invalid Arc Testnet transaction receipt");
  return { blockNumber, success: status === "0x1" };
}

export async function reconcileTransfer({ transferId, payer, recipient, amount }, fetcher = fetch) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(transferId) ||
      !address.test(payer) || !address.test(recipient) ||
      typeof amount !== "string" || !/^[1-9][0-9]{0,5}$/.test(amount)) {
    throw new Error("Expected a transfer UUID, payer, recipient and positive amount in USDC base units");
  }
  const response = await fetcher(`${endpoint}/${transferId}`, {
    redirect: "error", signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`Circle transfer lookup returned HTTP ${response.status}`);
  const receipt = await response.json();
  if (!receipt || receipt.id !== transferId || receipt.token !== "USDC" ||
      receipt.sendingNetwork !== network || receipt.recipientNetwork !== network ||
      receipt.fromAddress?.toLowerCase() !== payer.toLowerCase() ||
      receipt.toAddress?.toLowerCase() !== recipient.toLowerCase() || receipt.amount !== amount) {
    throw new Error("Circle receipt does not match the expected transfer");
  }
  const circleCompleted = receipt.status === "completed" && typeof receipt.txHash === "string" && hash.test(receipt.txHash);
  const txHash = circleCompleted ? receipt.txHash : null;
  const chainReceipt = txHash ? await readChainReceipt(txHash, fetcher) : null;
  return { transferId, network, amount, providerStatus: receipt.status,
    settled: chainReceipt?.success === true, txHash, chainReceipt };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [transferId, payer, recipient, amount] = process.argv.slice(2);
  try {
    const result = await reconcileTransfer({ transferId, payer, recipient, amount });
    console.log(JSON.stringify(result, null, 2));
    if (!result.settled) process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
