import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { artifacts, network } from "hardhat";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const { ethers } = await network.create();
  const [deployer] = await ethers.getSigners();
  const relayerAddress = process.env.RELAYER_ADDRESS || deployer.address;

  console.log("Deploying with:", deployer.address);
  console.log("Relayer address:", relayerAddress);

  const PodRegistry = await ethers.getContractFactory("PodRegistry");
  const contract = await PodRegistry.deploy(relayerAddress);
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("PodRegistry deployed to:", address);

  const artifact = await artifacts.readArtifact("PodRegistry");
  const outDir = path.resolve(__dirname, "../../contracts/blockchain");
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, "PodRegistry.abi.json"),
    JSON.stringify(artifact.abi, null, 2)
  );
  fs.writeFileSync(
    path.join(outDir, "deployment.json"),
    JSON.stringify(
      { address, relayer: relayerAddress, deployedAt: new Date().toISOString() },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});