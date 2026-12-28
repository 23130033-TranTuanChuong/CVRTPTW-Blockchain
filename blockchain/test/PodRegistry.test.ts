import { expect } from "chai";
import { network } from "hardhat";

describe("PodRegistry", function () {
  it("records, confirms 3 parties, verifies hash, and blocks overwrite", async function () {
    const { ethers } = await network.create();
    const [relayer, other] = await ethers.getSigners();

    const PodRegistry = await ethers.getContractFactory("PodRegistry");
    const contract = await PodRegistry.deploy(relayer.address);

    const orderKey = ethers.keccak256(ethers.toUtf8Bytes("ORD-2026-0001"));
    const podHash = ethers.keccak256(ethers.toUtf8Bytes("canonical-pod-v1"));

    await expect(
      contract.connect(other).recordPod(orderKey, podHash)
    ).to.be.revertedWithCustomError(contract, "OnlyRelayer");

    await expect(contract.connect(relayer).recordPod(orderKey, podHash))
      .to.emit(contract, "PodRecorded");

    await expect(
      contract.connect(relayer).recordPod(orderKey, podHash)
    ).to.be.revertedWithCustomError(contract, "PodAlreadyExists");

    await contract.connect(relayer).confirmPod(orderKey, 1);
    await contract.connect(relayer).confirmPod(orderKey, 2);
    await contract.connect(relayer).confirmPod(orderKey, 4);

    const pod = await contract.getPod(orderKey);
    expect(Number(pod.confirmationsMask)).to.equal(7);
    expect(await contract.verifyPod(orderKey, podHash)).to.equal(true);
  });
});