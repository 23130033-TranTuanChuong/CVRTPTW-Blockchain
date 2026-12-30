import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";

const app = express();
app.use(express.json());

const port = Number(process.env.PORT || 3001);
const rpcUrl = process.env.RPC_URL || "http://127.0.0.1:8545";
const privateKey = process.env.RELAYER_PRIVATE_KEY;

if (!privateKey) {
  throw new Error("Missing RELAYER_PRIVATE_KEY");
}

const deploymentPath = path.resolve(
  process.cwd(),
  process.env.DEPLOYMENT_PATH || "../../contracts/blockchain/deployment.json"
);
const abiPath = path.resolve(
  process.cwd(),
  process.env.ABI_PATH || "../../contracts/blockchain/PodRegistry.abi.json"
);

const deployment = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as {
  address: string;
};
const abi = JSON.parse(fs.readFileSync(abiPath, "utf8"));

const provider = new ethers.JsonRpcProvider(rpcUrl);
const wallet = new ethers.Wallet(privateKey, provider);
const contract = new ethers.Contract(deployment.address, abi, wallet);

// Khóa chống gửi trùng tx đồng thời theo orderKey
const inflightLocks = new Set<string>();

function toBytes32(input: string): string {
  if (/^0x[0-9a-fA-F]{64}$/.test(input)) {
    return input;
  }
  return ethers.keccak256(ethers.toUtf8Bytes(input));
}

async function withOrderLock<T>(orderKeyHex: string, fn: () => Promise<T>): Promise<T> {
  if (inflightLocks.has(orderKeyHex)) {
    throw new Error("ORDER_TX_IN_PROGRESS");
  }
  inflightLocks.add(orderKeyHex);
  try {
    return await fn();
  } finally {
    inflightLocks.delete(orderKeyHex);
  }
}

// 1. Ghi POD lên chain
app.post("/pod/record", async (req, res) => {
  try {
    const { orderKey, podHash } = req.body as { orderKey?: string; podHash?: string };
    if (!orderKey || !podHash) {
      return res.status(400).json({ error: "orderKey and podHash are required" });
    }

    const orderKeyHex = toBytes32(orderKey);
    const podHashHex = toBytes32(podHash);

    const receipt = await withOrderLock(orderKeyHex, async () => {
      const tx = await contract.recordPod(orderKeyHex, podHashHex);
      return await tx.wait();
    });

    return res.json({
      ok: true,
      orderKey: orderKeyHex,
      podHash: podHashHex,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
    });
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err?.shortMessage || err?.message || "recordPod failed",
    });
  }
});

// 2. Đồng kiểm từng bên: roleMask chỉ nhận 1, 2, hoặc 4
app.post("/pod/confirm", async (req, res) => {
  try {
    const { orderKey, roleMask } = req.body as { orderKey?: string; roleMask?: number };
    if (!orderKey || !roleMask || ![1, 2, 4].includes(roleMask)) {
      return res.status(400).json({ error: "orderKey and roleMask (1, 2, or 4) are required" });
    }

    const orderKeyHex = toBytes32(orderKey);
    const current = await contract.getPod(orderKeyHex);
    const currentMask = Number(current.confirmationsMask ?? current[1] ?? 0);

    // Chặn gọi trùng bit trước khi tốn gas
    if ((currentMask & roleMask) === roleMask) {
      return res.status(409).json({
        ok: false,
        error: "Role already confirmed this POD",
        confirmationsMask: currentMask,
      });
    }

    const receipt = await withOrderLock(orderKeyHex, async () => {
      const tx = await contract.confirmPod(orderKeyHex, roleMask);
      return await tx.wait();
    });

    const updated = await contract.getPod(orderKeyHex);
    const mask = Number(updated.confirmationsMask ?? updated[1] ?? 0);

    return res.json({
      ok: true,
      orderKey: orderKeyHex,
      roleMask,
      confirmationsMask: mask,
      completed3Parties: mask === 7,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
    });
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err?.shortMessage || err?.message || "confirmPod failed",
    });
  }
});

// 3. Đọc trạng thái POD
app.get("/pod/:orderKey", async (req, res) => {
  try {
    const orderKeyHex = toBytes32(req.params.orderKey);
    const pod = await contract.getPod(orderKeyHex);
    const mask = Number(pod.confirmationsMask ?? pod[1] ?? 0);

    return res.json({
      ok: true,
      orderKey: orderKeyHex,
      podHash: pod.podHash ?? pod[0],
      confirmationsMask: mask,
      disputed: Boolean(pod.disputed ?? pod[2]),
      completed3Parties: mask === 7,
    });
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err?.shortMessage || err?.message || "getPod failed",
    });
  }
});

// 4. Verify hash khớp on-chain
app.post("/pod/verify", async (req, res) => {
  try {
    const { orderKey, podHash } = req.body as { orderKey?: string; podHash?: string };
    if (!orderKey || !podHash) {
      return res.status(400).json({ error: "orderKey and podHash are required" });
    }

    const orderKeyHex = toBytes32(orderKey);
    const podHashHex = toBytes32(podHash);
    const valid = await contract.verifyPod(orderKeyHex, podHashHex);

    return res.json({
      ok: true,
      orderKey: orderKeyHex,
      podHash: podHashHex,
      valid: Boolean(valid),
    });
  } catch (err: any) {
    return res.status(400).json({
      ok: false,
      error: err?.shortMessage || err?.message || "verifyPod failed",
    });
  }
});

app.listen(port, () => {
  console.log(`Relayer listening on http://localhost:${port}`);
  console.log(`Relayer signer: ${wallet.address}`);
  console.log(`PodRegistry: ${deployment.address}`);
});