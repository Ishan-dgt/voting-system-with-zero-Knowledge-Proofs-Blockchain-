// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "./IZKPVerifier.sol";

/**
 * @title VotingContract
 * @notice Core voting contract supporting anonymous ZKP-verified voting
 * @dev Uses Groth16 proof verification to ensure voter eligibility without
 *      revealing voter identity. Nullifiers prevent double voting.
 *
 * Architecture:
 *   - Admin creates elections with a registered voter Merkle root
 *   - Voters generate ZK proof off-chain proving membership in Merkle tree
 *   - On-chain verifier checks proof; nullifier prevents re-use
 *   - Vote counts are public; voter↔vote mapping is cryptographically hidden
 */
contract VotingContract is Ownable, ReentrancyGuard, Pausable {
    // ─────────────────────────────────────────────────────────────
    // Types
    // ─────────────────────────────────────────────────────────────

    struct Candidate {
        uint256 id;
        string name;
        string party;
        string description;
        uint256 voteCount;
        bool exists;
    }

    struct Election {
        uint256 id;
        string title;
        string description;
        uint256 startTime;
        uint256 endTime;
        bytes32 voterMerkleRoot;   // Root of eligible-voter Merkle tree
        bool active;
        bool finalized;
        uint256 totalVotes;
        address creator;
        uint256[] candidateIds;
    }

    // ─────────────────────────────────────────────────────────────
    // State
    // ─────────────────────────────────────────────────────────────

    IZKPVerifier public zkpVerifier;

    uint256 private _electionCounter;
    uint256 private _candidateCounter;

    // electionId => Election
    mapping(uint256 => Election) public elections;

    // electionId => candidateId => Candidate
    mapping(uint256 => mapping(uint256 => Candidate)) public candidates;

    // Nullifier tracking: prevents double voting
    // nullifier = Poseidon(voter_secret, election_id) — computed in ZK circuit
    mapping(uint256 => mapping(bytes32 => bool)) public nullifierUsed;

    // Role-based access
    mapping(address => bool) public admins;

    // ─────────────────────────────────────────────────────────────
    // Events
    // ─────────────────────────────────────────────────────────────

    event ElectionCreated(
        uint256 indexed electionId,
        string title,
        uint256 startTime,
        uint256 endTime,
        address creator
    );
    event CandidateAdded(
        uint256 indexed electionId,
        uint256 indexed candidateId,
        string name
    );
    event VoteCast(
        uint256 indexed electionId,
        uint256 indexed candidateId,
        bytes32 nullifier // NOT linked to voter — safe to emit
    );
    event ElectionFinalized(uint256 indexed electionId, uint256 totalVotes);
    event MerkleRootUpdated(uint256 indexed electionId, bytes32 newRoot);
    event AdminAdded(address indexed admin);
    event AdminRemoved(address indexed admin);

    // ─────────────────────────────────────────────────────────────
    // Modifiers
    // ─────────────────────────────────────────────────────────────

    modifier onlyAdmin() {
        require(admins[msg.sender] || msg.sender == owner(), "Not admin");
        _;
    }

    modifier electionExists(uint256 _electionId) {
        require(elections[_electionId].id == _electionId, "Election not found");
        _;
    }

    modifier electionActive(uint256 _electionId) {
        Election storage e = elections[_electionId];
        require(e.active, "Election not active");
        require(block.timestamp >= e.startTime, "Election not started");
        require(block.timestamp <= e.endTime, "Election ended");
        _;
    }

    // ─────────────────────────────────────────────────────────────
    // Constructor
    // ─────────────────────────────────────────────────────────────

    constructor(address _zkpVerifier) Ownable(msg.sender) {
        require(_zkpVerifier != address(0), "Invalid verifier address");
        zkpVerifier = IZKPVerifier(_zkpVerifier);
        admins[msg.sender] = true;
    }

    // ─────────────────────────────────────────────────────────────
    // Admin Functions
    // ─────────────────────────────────────────────────────────────

    /**
     * @notice Create a new election
     * @param _title Human-readable election name
     * @param _description Election details
     * @param _startTime Unix timestamp for vote start
     * @param _endTime Unix timestamp for vote end
     * @param _voterMerkleRoot Merkle root of eligible voter commitments
     */
    function createElection(
        string calldata _title,
        string calldata _description,
        uint256 _startTime,
        uint256 _endTime,
        bytes32 _voterMerkleRoot
    ) external onlyAdmin whenNotPaused returns (uint256) {
        require(bytes(_title).length > 0, "Title required");
        require(_startTime >= block.timestamp, "Start must be future");
        require(_endTime > _startTime, "End must be after start");
        require(_voterMerkleRoot != bytes32(0), "Merkle root required");

        _electionCounter++;
        uint256 electionId = _electionCounter;

        elections[electionId] = Election({
            id: electionId,
            title: _title,
            description: _description,
            startTime: _startTime,
            endTime: _endTime,
            voterMerkleRoot: _voterMerkleRoot,
            active: true,
            finalized: false,
            totalVotes: 0,
            creator: msg.sender,
            candidateIds: new uint256[](0)
        });

        emit ElectionCreated(electionId, _title, _startTime, _endTime, msg.sender);
        return electionId;
    }

    /**
     * @notice Add a candidate to an election
     * @dev Can only add candidates before election starts
     */
    function addCandidate(
        uint256 _electionId,
        string calldata _name,
        string calldata _party,
        string calldata _description
    ) external onlyAdmin electionExists(_electionId) returns (uint256) {
        require(
            block.timestamp < elections[_electionId].startTime,
            "Cannot add candidate after election started"
        );
        require(bytes(_name).length > 0, "Name required");

        _candidateCounter++;
        uint256 candidateId = _candidateCounter;

        candidates[_electionId][candidateId] = Candidate({
            id: candidateId,
            name: _name,
            party: _party,
            description: _description,
            voteCount: 0,
            exists: true
        });

        elections[_electionId].candidateIds.push(candidateId);

        emit CandidateAdded(_electionId, candidateId, _name);
        return candidateId;
    }

    /**
     * @notice Update voter Merkle root (e.g., late registrations before start)
     */
    function updateMerkleRoot(
        uint256 _electionId,
        bytes32 _newRoot
    ) external onlyAdmin electionExists(_electionId) {
        require(
            block.timestamp < elections[_electionId].startTime,
            "Cannot update after election started"
        );
        elections[_electionId].voterMerkleRoot = _newRoot;
        emit MerkleRootUpdated(_electionId, _newRoot);
    }

    /**
     * @notice Finalize election after endTime
     */
    function finalizeElection(uint256 _electionId)
        external
        onlyAdmin
        electionExists(_electionId)
    {
        Election storage e = elections[_electionId];
        require(block.timestamp > e.endTime, "Election not ended");
        require(!e.finalized, "Already finalized");

        e.active = false;
        e.finalized = true;

        emit ElectionFinalized(_electionId, e.totalVotes);
    }

    // ─────────────────────────────────────────────────────────────
    // Voting
    // ─────────────────────────────────────────────────────────────

    /**
     * @notice Cast an anonymous vote using a zero-knowledge proof
     * @param _electionId Target election
     * @param _candidateId Chosen candidate
     * @param _nullifier Unique per-voter-per-election value (prevents double vote)
     * @param _proof Groth16 ZK proof bytes
     * @param _publicInputs Public circuit inputs [merkleRoot, nullifier, candidateId, electionId]
     *
     * @dev The ZK proof proves:
     *   1. The voter knows a secret that hashes to a commitment in the Merkle tree
     *   2. The nullifier is correctly derived from that secret + electionId
     *   3. The candidate ID is valid
     * Without revealing the voter's identity or secret.
     */
    function castVote(
        uint256 _electionId,
        uint256 _candidateId,
        bytes32 _nullifier,
        bytes calldata _proof,
        uint256[] calldata _publicInputs
    )
        external
        nonReentrant
        whenNotPaused
        electionExists(_electionId)
        electionActive(_electionId)
    {
        // 1. Check candidate exists
        require(
            candidates[_electionId][_candidateId].exists,
            "Candidate not found"
        );

        // 2. Check nullifier not already used (double-vote prevention)
        require(
            !nullifierUsed[_electionId][_nullifier],
            "Already voted in this election"
        );

        // 3. Verify the Merkle root in proof matches election's registered root
        Election storage e = elections[_electionId];
        require(
            _publicInputs.length >= 4,
            "Insufficient public inputs"
        );
        require(
            bytes32(_publicInputs[0]) == e.voterMerkleRoot,
            "Invalid Merkle root"
        );
        require(
            bytes32(_publicInputs[1]) == _nullifier,
            "Nullifier mismatch"
        );
        require(_publicInputs[2] == _candidateId, "Candidate ID mismatch");
        require(_publicInputs[3] == _electionId, "Election ID mismatch");

        // 4. Verify ZK proof on-chain
        bool proofValid = zkpVerifier.verifyProof(_proof, _publicInputs);
        require(proofValid, "Invalid ZK proof");

        // 5. Record nullifier — MUST happen before any external calls
        nullifierUsed[_electionId][_nullifier] = true;

        // 6. Increment vote count
        candidates[_electionId][_candidateId].voteCount++;
        e.totalVotes++;

        emit VoteCast(_electionId, _candidateId, _nullifier);
    }

    // ─────────────────────────────────────────────────────────────
    // Views
    // ─────────────────────────────────────────────────────────────

    function getElection(uint256 _electionId)
        external
        view
        electionExists(_electionId)
        returns (Election memory)
    {
        return elections[_electionId];
    }

    function getCandidate(uint256 _electionId, uint256 _candidateId)
        external
        view
        returns (Candidate memory)
    {
        require(
            candidates[_electionId][_candidateId].exists,
            "Candidate not found"
        );
        return candidates[_electionId][_candidateId];
    }

    function getCandidates(uint256 _electionId)
        external
        view
        electionExists(_electionId)
        returns (Candidate[] memory)
    {
        uint256[] memory ids = elections[_electionId].candidateIds;
        Candidate[] memory result = new Candidate[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            result[i] = candidates[_electionId][ids[i]];
        }
        return result;
    }

    function getElectionCount() external view returns (uint256) {
        return _electionCounter;
    }

    function hasVoted(uint256 _electionId, bytes32 _nullifier)
        external
        view
        returns (bool)
    {
        return nullifierUsed[_electionId][_nullifier];
    }

    // ─────────────────────────────────────────────────────────────
    // Admin management
    // ─────────────────────────────────────────────────────────────

    function addAdmin(address _admin) external onlyOwner {
        require(_admin != address(0), "Invalid address");
        admins[_admin] = true;
        emit AdminAdded(_admin);
    }

    function removeAdmin(address _admin) external onlyOwner {
        admins[_admin] = false;
        emit AdminRemoved(_admin);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function updateVerifier(address _newVerifier) external onlyOwner {
        require(_newVerifier != address(0), "Invalid verifier");
        zkpVerifier = IZKPVerifier(_newVerifier);
    }
}
