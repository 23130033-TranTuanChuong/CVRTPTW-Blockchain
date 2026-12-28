// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract PodRegistry {
    struct PodRecord {
        bytes32 podHash;
        uint8 confirmationsMask;
        uint256 recordedAt;
        bool disputed;
        bool exists;
    }

    address public immutable relayer;
    mapping(bytes32 => PodRecord) private pods;

    event PodRecorded(bytes32 indexed orderKey, bytes32 podHash, address indexed relayer, uint256 timestamp);
    event PodConfirmed(bytes32 indexed orderKey, uint8 roleMask, uint256 timestamp);
    event PodDisputed(bytes32 indexed orderKey, bytes32 reasonHash, uint256 timestamp);

    error OnlyRelayer();
    error InvalidOrderKey();
    error InvalidHash();
    error PodAlreadyExists();
    error PodNotFound();
    error InvalidRoleMask();
    error PodIsDisputed();

    modifier onlyRelayer() {
        if (msg.sender != relayer) revert OnlyRelayer();
        _;
    }

    constructor(address _relayer) {
        require(_relayer != address(0), "Invalid relayer");
        relayer = _relayer;
    }

    function recordPod(bytes32 orderKey, bytes32 podHash) external onlyRelayer {
        if (orderKey == bytes32(0)) revert InvalidOrderKey();
        if (podHash == bytes32(0)) revert InvalidHash();
        if (pods[orderKey].exists) revert PodAlreadyExists();

        pods[orderKey] = PodRecord({
            podHash: podHash,
            confirmationsMask: 0,
            recordedAt: block.timestamp,
            disputed: false,
            exists: true
        });

        emit PodRecorded(orderKey, podHash, msg.sender, block.timestamp);
    }

    function confirmPod(bytes32 orderKey, uint8 roleMask) external onlyRelayer {
        PodRecord storage pod = pods[orderKey];
        if (!pod.exists) revert PodNotFound();
        if (pod.disputed) revert PodIsDisputed();
        if (roleMask == 0 || roleMask > 7) revert InvalidRoleMask();

        pod.confirmationsMask |= roleMask;
        emit PodConfirmed(orderKey, pod.confirmationsMask, block.timestamp);
    }

    function disputePod(bytes32 orderKey, bytes32 reasonHash) external onlyRelayer {
        PodRecord storage pod = pods[orderKey];
        if (!pod.exists) revert PodNotFound();
        if (reasonHash == bytes32(0)) revert InvalidHash();

        pod.disputed = true;
        emit PodDisputed(orderKey, reasonHash, block.timestamp);
    }

    function getPod(bytes32 orderKey) external view returns (PodRecord memory) {
        return pods[orderKey];
    }

    function verifyPod(bytes32 orderKey, bytes32 candidateHash) external view returns (bool) {
        PodRecord storage pod = pods[orderKey];
        return pod.exists && !pod.disputed && pod.podHash == candidateHash;
    }
}