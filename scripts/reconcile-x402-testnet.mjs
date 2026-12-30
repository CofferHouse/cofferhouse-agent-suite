import { pathToFileURL } from "node:url";

const network = "eip155:5042002";
const endpoint = "https://gateway-api-testnet.circle.com/v1/x402/transfers";
const address = /^0x[0-9a-f]{40}$/i;
const hash = /^0x[0-9a-f]{64}$/i;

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
  const settled = receipt.status === "completed" && typeof receipt.txHash === "string" && hash.test(receipt.txHash);
  return { transferId, network, amount, providerStatus: receipt.status, settled, txHash: settled ? receipt.txHash : null };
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
