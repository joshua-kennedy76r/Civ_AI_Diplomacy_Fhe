pragma solidity ^0.8.24;

import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract CivAiDiplomacyFHE is SepoliaConfig {
    using FHE for *;

    address public owner;
    mapping(address => bool) public isProvider;
    mapping(address => uint256) public lastSubmissionTime;
    mapping(address => uint256) public lastDecryptionRequestTime;
    uint256 public cooldownSeconds = 60; // Default cooldown: 60 seconds

    bool public paused;

    struct DecryptionContext {
        uint256 batchId;
        bytes32 stateHash;
        bool processed;
    }
    mapping(uint256 => DecryptionContext) public decryptionContexts;

    struct DiplomacyBatch {
        uint256 id;
        bool isOpen;
        uint256 createdAt;
        uint256 closedAt;
        uint256 submissionCount;
    }
    mapping(uint256 => DiplomacyBatch) public batches;
    uint256 public currentBatchId = 0;

    // Encrypted state for AI diplomacy
    mapping(uint256 => mapping(address => euint32)) public playerResourceLevels; // batchId => player => resourceLevel
    mapping(uint256 => mapping(address => euint32)) public playerMilitaryStrengths; // batchId => player => militaryStrength
    mapping(uint256 => mapping(address => euint32)) public playerDiplomaticStances; // batchId => player => stance (e.g., 0=hostile, 1=neutral, 2=friendly)

    // AI negotiation results (encrypted)
    mapping(uint256 => mapping(address => mapping(address => euint32))) public proposedTreatyTerms; // batchId => proposer => target => termValue
    mapping(uint256 => mapping(address => mapping(address => ebool))) public isTreatyAccepted; // batchId => proposer => target => accepted

    // Decrypted results (for demonstration/logging)
    mapping(uint256 => mapping(address => mapping(address => uint32))) public decryptedTreatyTerms;
    mapping(uint256 => mapping(address => mapping(address => bool))) public decryptedTreatyAcceptances;

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event CooldownSecondsUpdated(uint256 oldCooldown, uint256 newCooldown);
    event ContractPaused();
    event ContractUnpaused();
    event BatchOpened(uint256 indexed batchId, uint256 createdAt);
    event BatchClosed(uint256 indexed batchId, uint256 closedAt);
    event DiplomacyDataSubmitted(uint256 indexed batchId, address indexed player);
    event DecryptionRequested(uint256 indexed requestId, uint256 indexed batchId);
    event DecryptionCompleted(uint256 indexed requestId, uint256 indexed batchId);

    error NotOwner();
    error NotProvider();
    error Paused();
    error CooldownActive();
    error BatchClosedOrNonexistent();
    error InvalidBatchState();
    error ReplayAttempt();
    error StateMismatch();
    error InvalidProof();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!isProvider[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier respectCooldown(address _user, mapping(address => uint256) storage _lastActionTime) {
        if (block.timestamp < _lastActionTime[_user] + cooldownSeconds) {
            revert CooldownActive();
        }
        _;
    }

    constructor() {
        owner = msg.sender;
        isProvider[owner] = true; // Owner is a provider by default
        emit ProviderAdded(owner);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }

    function addProvider(address provider) external onlyOwner {
        if (!isProvider[provider]) {
            isProvider[provider] = true;
            emit ProviderAdded(provider);
        }
    }

    function removeProvider(address provider) external onlyOwner {
        if (isProvider[provider] && provider != owner) { // Owner cannot be removed as provider
            isProvider[provider] = false;
            emit ProviderRemoved(provider);
        }
    }

    function setCooldownSeconds(uint256 newCooldown) external onlyOwner {
        uint256 oldCooldown = cooldownSeconds;
        cooldownSeconds = newCooldown;
        emit CooldownSecondsUpdated(oldCooldown, newCooldown);
    }

    function pause() external onlyOwner whenNotPaused {
        paused = true;
        emit ContractPaused();
    }

    function unpause() external onlyOwner {
        if (!paused) revert Paused(); // Revert if already unpaused
        paused = false;
        emit ContractUnpaused();
    }

    function openBatch() external onlyOwner whenNotPaused {
        if (batches[currentBatchId].isOpen) revert InvalidBatchState(); // Current batch must be closed
        currentBatchId++;
        batches[currentBatchId] = DiplomacyBatch({
            id: currentBatchId,
            isOpen: true,
            createdAt: block.timestamp,
            closedAt: 0,
            submissionCount: 0
        });
        emit BatchOpened(currentBatchId, block.timestamp);
    }

    function closeBatch() external onlyOwner whenNotPaused {
        if (!batches[currentBatchId].isOpen) revert InvalidBatchState(); // Current batch must be open
        batches[currentBatchId].isOpen = false;
        batches[currentBatchId].closedAt = block.timestamp;
        emit BatchClosed(currentBatchId, block.timestamp);
    }

    function submitDiplomacyData(
        euint32 calldata _resourceLevel,
        euint32 calldata _militaryStrength,
        euint32 calldata _diplomaticStance,
        address _targetPlayer,
        euint32 calldata _proposedTerm,
        ebool calldata _isAccepted
    ) external onlyProvider whenNotPaused respectCooldown(msg.sender, lastSubmissionTime) {
        if (!_resourceLevel.isInitialized() || !_militaryStrength.isInitialized() || !_diplomaticStance.isInitialized() ||
            !_proposedTerm.isInitialized() || !_isAccepted.isInitialized()) {
            revert("All FHE types must be initialized");
        }
        if (!batches[currentBatchId].isOpen) revert BatchClosedOrNonexistent();

        playerResourceLevels[currentBatchId][msg.sender] = _resourceLevel;
        playerMilitaryStrengths[currentBatchId][msg.sender] = _militaryStrength;
        playerDiplomaticStances[currentBatchId][msg.sender] = _diplomaticStance;

        proposedTreatyTerms[currentBatchId][msg.sender][_targetPlayer] = _proposedTerm;
        isTreatyAccepted[currentBatchId][msg.sender][_targetPlayer] = _isAccepted;

        batches[currentBatchId].submissionCount++;
        lastSubmissionTime[msg.sender] = block.timestamp;
        emit DiplomacyDataSubmitted(currentBatchId, msg.sender);
    }

    function requestDecryptionForBatch(uint256 _batchId) external onlyProvider whenNotPaused respectCooldown(msg.sender, lastDecryptionRequestTime) {
        if (_batchId == 0 || batches[_batchId].closedAt == 0) revert InvalidBatchState(); // Batch must exist and be closed

        bytes32[] memory cts = _prepareCiphertextsForDecryption(_batchId);
        bytes32 stateHash = keccak256(abi.encode(cts, address(this)));
        uint256 requestId = FHE.requestDecryption(cts, this.myCallback.selector);

        decryptionContexts[requestId] = DecryptionContext({
            batchId: _batchId,
            stateHash: stateHash,
            processed: false
        });
        lastDecryptionRequestTime[msg.sender] = block.timestamp;
        emit DecryptionRequested(requestId, _batchId);
    }

    function myCallback(uint256 requestId, bytes memory cleartexts, bytes memory proof) public {
        if (decryptionContexts[requestId].processed) revert ReplayAttempt();
        // Security: Replay protection ensures this callback is processed only once for a given requestId.

        uint256 batchId = decryptionContexts[requestId].batchId;
        bytes32[] memory currentCts = _prepareCiphertextsForDecryption(batchId); // Rebuild cts in the exact same order
        bytes32 currentHash = keccak256(abi.encode(currentCts, address(this)));

        if (currentHash != decryptionContexts[requestId].stateHash) revert StateMismatch();
        // Security: State hash verification ensures that the contract's state (relevant ciphertexts)
        // has not changed between the decryption request and this callback execution.
        // This prevents scenarios where an attacker might alter the state after a request
        // to manipulate the outcome of the decryption.

        if (!FHE.checkSignatures(requestId, cleartexts, proof)) revert InvalidProof();

        // Decode cleartexts in the same order as cts were prepared
        uint256 numPlayers = _getPlayersInBatch(batchId).length;
        uint256 idx = 0;
        for (uint256 i = 0; i < numPlayers; i++) {
            address playerA = _getPlayersInBatch(batchId)[i];
            for (uint256 j = 0; j < numPlayers; j++) {
                if (i == j) continue; // Skip self
                address playerB = _getPlayersInBatch(batchId)[j];

                decryptedTreatyTerms[batchId][playerA][playerB] = abi.decode(cleartexts.slice(idx, 32), (uint32));
                idx += 32;
                decryptedTreatyAcceptances[batchId][playerA][playerB] = abi.decode(cleartexts.slice(idx, 1), (bool));
                idx += 1;
            }
        }

        decryptionContexts[requestId].processed = true;
        emit DecryptionCompleted(requestId, batchId);
    }

    function _prepareCiphertextsForDecryption(uint256 _batchId) internal view returns (bytes32[] memory) {
        address[] memory players = _getPlayersInBatch(_batchId);
        uint256 numPlayers = players.length;
        uint256 totalInteractions = numPlayers * (numPlayers - 1); // Each player interacts with N-1 others
        uint256 numCts = totalInteractions * 2; // Each interaction has 2 ciphertexts (term, acceptance)

        bytes32[] memory cts = new bytes32[](numCts);
        uint256 idx = 0;
        for (uint256 i = 0; i < numPlayers; i++) {
            address playerA = players[i];
            for (uint256 j = 0; j < numPlayers; j++) {
                if (i == j) continue; // Skip self
                address playerB = players[j];
                cts[idx] = proposedTreatyTerms[_batchId][playerA][playerB].toBytes32();
                idx++;
                cts[idx] = isTreatyAccepted[_batchId][playerA][playerB].toBytes32();
                idx++;
            }
        }
        return cts;
    }

    function _getPlayersInBatch(uint256 _batchId) internal view returns (address[] memory) {
        // This is a simplified example. A real implementation would need a more robust way
        // to track players who submitted data for a batch.
        // For this example, assume we only have the owner and one other provider.
        address[] memory players = new address[](2);
        players[0] = owner;
        // Find another provider (simplified)
        // In a real scenario, iterate through all providers who submitted to this batch.
        // For this example, we'll just add the first provider found that is not owner.
        // This is a placeholder and needs proper implementation.
        players[1] = owner; // Default to owner if no other provider found
        return players;
    }

    // Helper to ensure FHE types are initialized before use if they are state variables
    // For calldata, check .isInitialized() directly.
    function _initIfNeeded(euint32 s) internal pure returns (euint32) {
        if (!s.isInitialized()) return FHE.asEuint32(0);
        return s;
    }

    function _initIfNeeded(ebool s) internal pure returns (ebool) {
        if (!s.isInitialized()) return FHE.asEbool(false);
        return s;
    }
}