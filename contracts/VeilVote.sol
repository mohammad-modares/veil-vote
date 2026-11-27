// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title VeilVote — minimal voting contract for X Layer testnet (1952)
/// @notice The contract records THAT an address voted and the manifest hash
/// of that address's E2E-encrypted ballot. It NEVER stores the vote choice.
/// The choice only exists inside the sealed ballot (TapeRelay sealed box),
/// readable solely by the holder of the poll's tally secret key.
/// @dev Deploy on X Layer testnet via Remix + MetaMask — see DEPLOY.md.
/// The same contract deploys unchanged to X Layer mainnet (196).
contract VeilVote {
    struct Poll {
        address creator;
        string question;
        string[] options;
        uint256 deadline;
        /// "x25519:..." public key of the tally key holder — public, not secret.
        string tallyKey;
        bool closed;
        uint256 voteCount;
    }

    Poll[] public polls;

    /// pollId => voter => manifest hash of the voter's sealed ballot.
    mapping(uint256 => mapping(address => bytes32)) public ballotManifest;
    mapping(uint256 => mapping(address => bool)) public hasVoted;
    /// pollId => manifest hash of the published anonymized results file.
    mapping(uint256 => bytes32) public resultsManifest;

    event PollCreated(
        uint256 indexed pollId,
        address indexed creator,
        string question,
        uint256 deadline
    );
    event VoteCast(
        uint256 indexed pollId,
        address indexed voter,
        bytes32 manifestHash
    );
    event PollClosed(uint256 indexed pollId);
    event ResultsPublished(uint256 indexed pollId, bytes32 resultsManifest);

    /// @notice Create a poll. `tallyKey` is the "x25519:..." public key whose
    /// secret key the creator keeps; voters seal ballots to it.
    function createPoll(
        string calldata question,
        string[] calldata options,
        uint256 deadline,
        string calldata tallyKey
    ) external returns (uint256) {
        require(options.length >= 2 && options.length <= 6, "2-6 options");
        require(deadline > block.timestamp, "deadline must be in the future");
        require(bytes(tallyKey).length > 0, "tally key required");
        polls.push(
            Poll({
                creator: msg.sender,
                question: question,
                options: options,
                deadline: deadline,
                tallyKey: tallyKey,
                closed: false,
                voteCount: 0
            })
        );
        uint256 pollId = polls.length - 1;
        emit PollCreated(pollId, msg.sender, question, deadline);
        return pollId;
    }

    /// @notice Cast a vote: records participation + the manifest hash of the
    /// sealed ballot. The vote choice is NOT an argument — it is inside the
    /// sealed ballot, off-chain. One vote per address per poll.
    function castVote(uint256 pollId, bytes32 manifestHash) external {
        require(pollId < polls.length, "poll does not exist");
        Poll storage p = polls[pollId];
        require(!p.closed, "poll closed");
        require(block.timestamp <= p.deadline, "voting ended");
        require(!hasVoted[pollId][msg.sender], "already voted");
        require(manifestHash != bytes32(0), "manifest required");
        hasVoted[pollId][msg.sender] = true;
        ballotManifest[pollId][msg.sender] = manifestHash;
        p.voteCount += 1;
        emit VoteCast(pollId, msg.sender, manifestHash);
    }

    /// @notice Close a poll early (creator only).
    function closePoll(uint256 pollId) external {
        require(pollId < polls.length, "poll does not exist");
        Poll storage p = polls[pollId];
        require(msg.sender == p.creator, "only creator");
        require(!p.closed, "already closed");
        p.closed = true;
        emit PollClosed(pollId);
    }

    /// @notice Publish the anonymized results (creator only, after deadline
    /// or after closing). `manifest` is the TapeRelay manifest hash
    /// of the public file containing { counts, anonymizedBallots } — choices
    /// only, with voter linkage stripped. The file itself is public; the
    /// manifest hash on-chain makes the publication tamper-evident.
    function publishResults(uint256 pollId, bytes32 manifest) external {
        require(pollId < polls.length, "poll does not exist");
        Poll storage p = polls[pollId];
        require(msg.sender == p.creator, "only creator");
        require(
            p.closed || block.timestamp > p.deadline,
            "poll still open"
        );
        require(manifest != bytes32(0), "manifest required");
        resultsManifest[pollId] = manifest;
        emit ResultsPublished(pollId, manifest);
    }

    function getPoll(
        uint256 pollId
    )
        external
        view
        returns (
            address creator,
            string memory question,
            string[] memory options,
            uint256 deadline,
            string memory tallyKey,
            bool closed,
            uint256 voteCount
        )
    {
        require(pollId < polls.length, "poll does not exist");
        Poll storage p = polls[pollId];
        return (
            p.creator,
            p.question,
            p.options,
            p.deadline,
            p.tallyKey,
            p.closed,
            p.voteCount
        );
    }

    function pollCount() external view returns (uint256) {
        return polls.length;
    }
}
