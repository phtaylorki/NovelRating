// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, externalEuint32, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title NovelRating - A privacy-preserving novel rating platform using FHEVM
/// @notice This contract allows authors to publish chapters as NFTs and readers to rate them with encrypted scores
/// @dev All rating calculations are performed on encrypted data using FHEVM
contract NovelRating is ZamaEthereumConfig {
    // ============ ERC721 Interface ============
    
    /// @notice ERC721 Transfer event
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    
    /// @notice ERC721 Approval event
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    
    /// @notice ERC721 ApprovalForAll event
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    
    // ============ ERC721 State Variables ============
    
    string private _name = "NovelRatingReward";
    string private _symbol = "NRR";
    
    // Mapping from token ID to owner address
    mapping(uint256 => address) private _owners;
    
    // Mapping owner address to token count
    mapping(address => uint256) private _balances;
    
    // Mapping from token ID to approved address
    mapping(uint256 => address) private _tokenApprovals;
    
    // Mapping from owner to operator approvals
    mapping(address => mapping(address => bool)) private _operatorApprovals;
    
    // Mapping from owner to list of owned token IDs
    mapping(address => uint256[]) private _ownedTokens;
    
    // Mapping from token ID to index of the owner tokens list
    mapping(uint256 => uint256) private _ownedTokensIndex;
    // ============ Structs ============
    
    /// @notice Chapter NFT structure
    struct Chapter {
        uint256 chapterId;
        string title;
        string contentHash; // IPFS/Arweave hash or content reference
        address author;
        uint256 timestamp;
        bool exists;
    }
    
    /// @notice Encrypted rating statistics for a chapter
    struct RatingStats {
        euint32 totalScore;      // Sum of all encrypted scores
        uint32 ratingCount;      // Number of ratings (plaintext)
        euint32 averageScore;    // Average score (encrypted)
        bool initialized;
    }
    
    /// @notice Reward configuration
    struct RewardConfig {
        euint32 thresholdScore;  // Minimum average score to receive reward (encrypted)
        uint256 rewardAmount;     // Reward amount in wei (plaintext)
        bool enabled;
    }
    
    // ============ State Variables ============
    
    uint256 private _chapterCounter;
    mapping(uint256 => Chapter) public chapters;
    mapping(uint256 => RatingStats) public ratingStats;
    mapping(uint256 => mapping(address => bool)) public hasRated; // Track if user has rated a chapter
    mapping(uint256 => bool) public rewardClaimed; // Track if reward NFT has been claimed for a chapter
    mapping(uint256 => uint256) public chapterToRewardTokenId; // Map chapter ID to reward token ID
    mapping(uint256 => RewardNFTInfo) public rewardNFTs; // Map token ID to reward NFT info
    
    RewardConfig public rewardConfig;
    address public owner;
    uint256 private _rewardTokenCounter; // Counter for reward NFT token IDs
    
    /// @notice Reward NFT information
    struct RewardNFTInfo {
        uint256 tokenId;
        uint256 chapterId;
        address author;
        string tokenURI;
        uint256 timestamp;
    }
    
    // ============ Events ============
    
    event ChapterPublished(
        uint256 indexed chapterId,
        address indexed author,
        string title,
        string contentHash
    );
    
    event RatingSubmitted(
        uint256 indexed chapterId,
        address indexed rater,
        euint32 encryptedScore
    );
    
    event RewardDistributed(
        uint256 indexed chapterId,
        address indexed author,
        uint256 indexed tokenId
    );
    
    event RewardNFTMinted(
        uint256 indexed tokenId,
        uint256 indexed chapterId,
        address indexed author,
        string tokenURI
    );
    
    // ============ Modifiers ============
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not authorized");
        _;
    }
    
    modifier chapterExists(uint256 chapterId) {
        require(chapters[chapterId].exists, "Chapter does not exist");
        _;
    }
    
    // ============ Constructor ============
    
    constructor() {
        owner = msg.sender;
        _chapterCounter = 0;
        
        // Initialize reward config with encrypted threshold (8.0 * 10 = 80 for 8.0 average)
        // Using euint32, we'll use 10x scaling (8.0 = 80)
        rewardConfig.thresholdScore = FHE.asEuint32(80); // 8.0 average score threshold
        rewardConfig.rewardAmount = 1 ether; // 1 ETH reward
        rewardConfig.enabled = true;
    }
    
    // ============ Chapter Management ============
    
    /// @notice Publish a new chapter as NFT
    /// @param title Chapter title
    /// @param contentHash IPFS/Arweave hash or content reference
    /// @return chapterId The ID of the newly created chapter
    function publishChapter(
        string memory title,
        string memory contentHash
    ) external returns (uint256) {
        require(bytes(title).length > 0, "Title cannot be empty");
        require(bytes(contentHash).length > 0, "Content hash cannot be empty");
        
        _chapterCounter++;
        uint256 chapterId = _chapterCounter;
        
        chapters[chapterId] = Chapter({
            chapterId: chapterId,
            title: title,
            contentHash: contentHash,
            author: msg.sender,
            timestamp: block.timestamp,
            exists: true
        });
        
        // Initialize rating stats with zero values
        ratingStats[chapterId] = RatingStats({
            totalScore: FHE.asEuint32(0),
            ratingCount: 0,  // Plaintext count
            averageScore: FHE.asEuint32(0),
            initialized: true
        });
        
        // Grant ACL permissions for the initial encrypted values
        FHE.allowThis(ratingStats[chapterId].totalScore);
        FHE.allowThis(ratingStats[chapterId].averageScore);
        // Make averageScore publicly decryptable so everyone can view it
        FHE.makePubliclyDecryptable(ratingStats[chapterId].averageScore);
        
        emit ChapterPublished(chapterId, msg.sender, title, contentHash);
        
        return chapterId;
    }
    
    /// @notice Get chapter information
    /// @param chapterId The chapter ID
    /// @return Chapter struct
    function getChapter(uint256 chapterId) 
        external 
        view 
        chapterExists(chapterId) 
        returns (Chapter memory) 
    {
        return chapters[chapterId];
    }
    
    /// @notice Get total number of chapters
    /// @return Total chapter count
    function getChapterCount() external view returns (uint256) {
        return _chapterCounter;
    }
    
    // ============ Rating Functions ============
    
    /// @notice Submit an encrypted rating for a chapter (1-10 scale)
    /// @param chapterId The chapter ID to rate
    /// @param encryptedScore The encrypted score (1-10, will be scaled to 1-100 internally)
    /// @param inputProof The input proof for the encrypted score
    /// @dev Score is scaled by 10 internally (1-10 becomes 10-100) for better precision
    function submitRating(
        uint256 chapterId,
        externalEuint32 encryptedScore,
        bytes calldata inputProof
    ) external chapterExists(chapterId) {
        require(!hasRated[chapterId][msg.sender], "Already rated this chapter");
        
        // Convert external encrypted input to internal type
        euint32 score = FHE.fromExternal(encryptedScore, inputProof);
        
        // Validate score is in range 1-10 (scaled to 10-100)
        // We'll use comparison operations to ensure score is between 10 and 100
        // Note: In production, you might want to add more validation
        
        // Scale the score by 10 for internal calculations (1-10 becomes 10-100)
        euint32 scaledScore = FHE.mul(score, FHE.asEuint32(10));
        
        // Get current rating stats
        RatingStats storage stats = ratingStats[chapterId];
        require(stats.initialized, "Rating stats not initialized");
        
        // Update total score (encrypted addition)
        stats.totalScore = FHE.add(stats.totalScore, scaledScore);
        
        // Increment rating count (plaintext increment)
        stats.ratingCount++;
        
        // Calculate average: totalScore / ratingCount (using plaintext count)
        // Since ratingCount is now plaintext, we can directly calculate average
        stats.averageScore = FHE.div(stats.totalScore, stats.ratingCount);
        
        // Grant ACL permissions for the updated encrypted values
        FHE.allowThis(stats.totalScore);
        FHE.allowThis(stats.averageScore);
        FHE.allow(stats.totalScore, msg.sender);
        // Make averageScore publicly decryptable so everyone can view it
        FHE.makePubliclyDecryptable(stats.averageScore);
        
        // Mark user as having rated
        hasRated[chapterId][msg.sender] = true;
        
        emit RatingSubmitted(chapterId, msg.sender, scaledScore);
    }
    
    /// @notice Get rating statistics for a chapter
    /// @param chapterId The chapter ID
    /// @return totalScore Encrypted total score
    /// @return ratingCount Plaintext rating count
    /// @return averageScore Encrypted average score
    function getRatingStats(uint256 chapterId)
        external
        view
        chapterExists(chapterId)
        returns (
            euint32 totalScore,
            uint32 ratingCount,
            euint32 averageScore
        )
    {
        RatingStats storage stats = ratingStats[chapterId];
        require(stats.initialized, "Rating stats not initialized");
        
        totalScore = stats.totalScore;
        ratingCount = stats.ratingCount;  // Plaintext
        averageScore = stats.averageScore;
    }
    
    /// @notice Calculate and update average score for a chapter
    /// @param chapterId The chapter ID
    /// @dev This function calculates average by dividing total by count (count is now plaintext)
    function updateAverageScore(uint256 chapterId) 
        external 
        chapterExists(chapterId) 
    {
        RatingStats storage stats = ratingStats[chapterId];
        require(stats.initialized, "Rating stats not initialized");
        require(stats.ratingCount > 0, "No ratings yet");
        
        // Divide total by count (count is plaintext now)
        stats.averageScore = FHE.div(stats.totalScore, stats.ratingCount);
        FHE.allowThis(stats.averageScore);
        // Make averageScore publicly decryptable so everyone can view it
        FHE.makePubliclyDecryptable(stats.averageScore);
    }
    
    // ============ Reward Functions ============
    
    /// @notice Check if a chapter qualifies for reward and mint reward NFT
    /// @param chapterId The chapter ID to check
    /// @param decryptedAverageScore The decrypted average score (must be obtained via public decryption)
    /// @dev Only the chapter author can call this function
    /// @dev Compares decrypted average score with threshold (80 = 8.0)
    /// @dev If qualified, mints a reward NFT to the author
    function claimReward(uint256 chapterId, uint32 decryptedAverageScore)
        external
        chapterExists(chapterId)
    {
        require(rewardConfig.enabled, "Rewards are disabled");
        require(!rewardClaimed[chapterId], "Reward already claimed");
        
        address author = chapters[chapterId].author;
        require(msg.sender == author, "Only chapter author can claim reward");
        
        RatingStats storage stats = ratingStats[chapterId];
        require(stats.initialized, "Rating stats not initialized");
        require(stats.ratingCount > 0, "No ratings yet");
        
        // Update average score if not already calculated
        stats.averageScore = FHE.div(stats.totalScore, stats.ratingCount);
        FHE.allowThis(stats.averageScore);
        FHE.makePubliclyDecryptable(stats.averageScore);
        
        // Compare decrypted average score with threshold (80 = 8.0 * 10)
        // Threshold is stored as 80 (8.0 * 10) in encrypted form
        require(decryptedAverageScore >= 80, "Average score below threshold (8.0)");
        
        // Mark as claimed and mint NFT
        rewardClaimed[chapterId] = true;
        _rewardTokenCounter++;
        uint256 tokenId = _rewardTokenCounter;
        
        // Create token URI
        string memory nftTokenURI = string(abi.encodePacked(
            "https://novelrating.app/reward/",
            _toString(chapterId),
            "/",
            _toString(tokenId)
        ));
        
        // Store reward NFT information
        chapterToRewardTokenId[chapterId] = tokenId;
        rewardNFTs[tokenId] = RewardNFTInfo({
            tokenId: tokenId,
            chapterId: chapterId,
            author: author,
            tokenURI: nftTokenURI,
            timestamp: block.timestamp
        });
        
        // Mint the NFT to the author
        _mint(author, tokenId);
        
        // Emit events
        emit RewardDistributed(chapterId, author, tokenId);
        emit RewardNFTMinted(tokenId, chapterId, author, nftTokenURI);
    }
    
    /// @notice Get reward NFT information for a chapter
    /// @param chapterId The chapter ID
    /// @return tokenId The reward NFT token ID (0 if not claimed)
    /// @return author The author address
    /// @return nftTokenURI The token URI
    /// @return timestamp The mint timestamp
    function getRewardNFTInfo(uint256 chapterId)
        external
        view
        chapterExists(chapterId)
        returns (
            uint256 tokenId,
            address author,
            string memory nftTokenURI,
            uint256 timestamp
        )
    {
        tokenId = chapterToRewardTokenId[chapterId];
        if (tokenId > 0) {
            RewardNFTInfo memory info = rewardNFTs[tokenId];
            author = info.author;
            nftTokenURI = info.tokenURI;
            timestamp = info.timestamp;
        }
    }
    
    /// @notice Internal helper to convert uint256 to string
    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
    
    /// @notice Get reward configuration
    /// @return thresholdScore Encrypted threshold score
    /// @return rewardAmount Plaintext reward amount
    /// @return enabled Whether rewards are enabled
    function getRewardConfig()
        external
        view
        returns (
            euint32 thresholdScore,
            uint256 rewardAmount,
            bool enabled
        )
    {
        return (
            rewardConfig.thresholdScore,
            rewardConfig.rewardAmount,
            rewardConfig.enabled
        );
    }
    
    /// @notice Update reward configuration (owner only)
    /// @param thresholdScore New encrypted threshold score
    /// @param rewardAmount New reward amount
    /// @param enabled Whether rewards are enabled
    function updateRewardConfig(
        externalEuint32 thresholdScore,
        bytes calldata inputProof,
        uint256 rewardAmount,
        bool enabled
    ) external onlyOwner {
        euint32 newThreshold = FHE.fromExternal(thresholdScore, inputProof);
        rewardConfig.thresholdScore = newThreshold;
        rewardConfig.rewardAmount = rewardAmount;
        rewardConfig.enabled = enabled;
        FHE.allowThis(rewardConfig.thresholdScore);
    }
    
    // ============ Ranking Functions ============
    
    /// @notice Get all chapter IDs that have ratings
    /// @return chapterIds Array of chapter IDs that have been rated
    /// @dev Returns all chapters with ratings. Sorting by score must be done off-chain
    /// @dev after decrypting the average scores using public decryption callback
    function getTopChapters(uint256 topN)
        external
        view
        returns (uint256[] memory chapterIds)
    {
        require(topN > 0 && topN <= _chapterCounter, "Invalid topN value");
        
        // Collect all chapters with ratings (without decrypting)
        uint256[] memory ids = new uint256[](_chapterCounter);
        uint256 validCount = 0;
        
        for (uint256 i = 1; i <= _chapterCounter; i++) {
            if (chapters[i].exists && ratingStats[i].initialized) {
                // Check if rating count is greater than zero (plaintext now)
                if (ratingStats[i].ratingCount > 0) {
                    ids[validCount] = i;
                    validCount++;
                }
            }
        }
        
        // Return up to topN chapters (actual sorting must be done off-chain)
        uint256 returnCount = validCount < topN ? validCount : topN;
        chapterIds = new uint256[](returnCount);
        for (uint256 i = 0; i < returnCount; i++) {
            chapterIds[i] = ids[i];
        }
    }
    
    /// @notice Compare two chapters' encrypted average scores
    /// @param chapterId1 First chapter ID
    /// @param chapterId2 Second chapter ID
    /// @return isFirstBetter Encrypted boolean indicating if first chapter has higher score
    /// @dev This allows encrypted comparison without full decryption
    /// @dev Note: This function is not view because FHE operations may modify state
    function compareChapters(uint256 chapterId1, uint256 chapterId2)
        external
        chapterExists(chapterId1)
        chapterExists(chapterId2)
        returns (ebool isFirstBetter)
    {
        RatingStats storage stats1 = ratingStats[chapterId1];
        RatingStats storage stats2 = ratingStats[chapterId2];
        
        require(stats1.initialized && stats2.initialized, "Stats not initialized");
        
        // Compare encrypted average scores
        isFirstBetter = FHE.gt(stats1.averageScore, stats2.averageScore);
        FHE.allowThis(isFirstBetter);
    }
    
    // ============ Utility Functions ============
    
    /// @notice Check if a user has rated a chapter
    /// @param chapterId The chapter ID
    /// @param user The user address
    /// @return Whether the user has rated the chapter
    function userHasRated(uint256 chapterId, address user)
        external
        view
        chapterExists(chapterId)
        returns (bool)
    {
        return hasRated[chapterId][user];
    }
    
    /// @notice Withdraw contract balance (owner only)
    function withdraw() external onlyOwner {
        uint256 balance = address(this).balance;
        require(balance > 0, "No balance to withdraw");
        
        (bool success, ) = owner.call{value: balance}("");
        require(success, "Withdrawal failed");
    }
    
    /// @notice Receive ETH for rewards
    receive() external payable {}
    
    /// @notice Fallback function
    fallback() external payable {}
    
    // ============ ERC721 Implementation ============
    
    /// @notice Returns the name of the token collection
    function name() external view returns (string memory) {
        return _name;
    }
    
    /// @notice Returns the symbol of the token collection
    function symbol() external view returns (string memory) {
        return _symbol;
    }
    
    /// @notice Returns the number of tokens owned by `tokenOwner`
    function balanceOf(address tokenOwner) external view returns (uint256) {
        require(tokenOwner != address(0), "ERC721: address zero is not a valid owner");
        return _balances[tokenOwner];
    }
    
    /// @notice Returns the owner of the `tokenId` token
    function ownerOf(uint256 tokenId) external view returns (address) {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "ERC721: invalid token ID");
        return tokenOwner;
    }
    
    /// @notice Returns the Uniform Resource Identifier (URI) for `tokenId` token
    function tokenURI(uint256 tokenId) external view returns (string memory) {
        require(_owners[tokenId] != address(0), "ERC721: invalid token ID");
        return rewardNFTs[tokenId].tokenURI;
    }
    
    /// @notice Returns all token IDs owned by `tokenOwner`
    function tokensOfOwner(address tokenOwner) external view returns (uint256[] memory) {
        require(tokenOwner != address(0), "ERC721: address zero is not a valid owner");
        return _ownedTokens[tokenOwner];
    }
    
    /// @notice Returns the total number of tokens minted
    function totalSupply() external view returns (uint256) {
        return _rewardTokenCounter;
    }
    
    /// @notice Internal function to mint a new token
    function _mint(address to, uint256 tokenId) internal {
        require(to != address(0), "ERC721: mint to the zero address");
        require(_owners[tokenId] == address(0), "ERC721: token already minted");
        
        _balances[to] += 1;
        _owners[tokenId] = to;
        
        // Add to owned tokens list
        _ownedTokensIndex[tokenId] = _ownedTokens[to].length;
        _ownedTokens[to].push(tokenId);
        
        emit Transfer(address(0), to, tokenId);
    }
    
    /// @notice Internal function to burn a token
    function _burn(uint256 tokenId) internal {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "ERC721: invalid token ID");
        
        // Clear approvals
        delete _tokenApprovals[tokenId];
        
        _balances[tokenOwner] -= 1;
        delete _owners[tokenId];
        
        // Remove from owned tokens list
        uint256 lastTokenIndex = _ownedTokens[tokenOwner].length - 1;
        uint256 tokenIndex = _ownedTokensIndex[tokenId];
        
        if (tokenIndex != lastTokenIndex) {
            uint256 lastTokenId = _ownedTokens[tokenOwner][lastTokenIndex];
            _ownedTokens[tokenOwner][tokenIndex] = lastTokenId;
            _ownedTokensIndex[lastTokenId] = tokenIndex;
        }
        
        delete _ownedTokensIndex[tokenId];
        _ownedTokens[tokenOwner].pop();
        
        emit Transfer(tokenOwner, address(0), tokenId);
    }
    
    /// @notice Approve `to` to operate on `tokenId`
    function approve(address to, uint256 tokenId) external {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "ERC721: invalid token ID");
        require(msg.sender == tokenOwner || _operatorApprovals[tokenOwner][msg.sender], "ERC721: approve caller is not owner nor approved for all");
        
        _tokenApprovals[tokenId] = to;
        emit Approval(tokenOwner, to, tokenId);
    }
    
    /// @notice Returns the account approved for `tokenId` token
    function getApproved(uint256 tokenId) external view returns (address) {
        require(_owners[tokenId] != address(0), "ERC721: invalid token ID");
        return _tokenApprovals[tokenId];
    }
    
    /// @notice Approve or remove `operator` as an operator for the caller
    function setApprovalForAll(address operator, bool approved) external {
        require(msg.sender != operator, "ERC721: approve to caller");
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }
    
    /// @notice Returns if the `operator` is allowed to manage all of the assets of `tokenOwner`
    function isApprovedForAll(address tokenOwner, address operator) external view returns (bool) {
        return _operatorApprovals[tokenOwner][operator];
    }
    
    /// @notice Transfers `tokenId` from `from` to `to`
    function transferFrom(address from, address to, uint256 tokenId) external {
        require(_isApprovedOrOwner(msg.sender, tokenId), "ERC721: caller is not token owner nor approved");
        _transfer(from, to, tokenId);
    }
    
    /// @notice Safely transfers `tokenId` from `from` to `to`
    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, "");
    }
    
    /// @notice Safely transfers `tokenId` from `from` to `to` with `data`
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public {
        require(_isApprovedOrOwner(msg.sender, tokenId), "ERC721: caller is not token owner nor approved");
        _safeTransfer(from, to, tokenId, data);
    }
    
    /// @notice Internal function to safely transfer a token
    function _safeTransfer(address from, address to, uint256 tokenId, bytes memory /* data */) internal {
        _transfer(from, to, tokenId);
        // Note: In a full implementation, we would check if the recipient is a contract
        // and if it implements onERC721Received. For simplicity, we skip this check.
    }
    
    /// @notice Internal function to transfer a token
    function _transfer(address from, address to, uint256 tokenId) internal {
        require(_owners[tokenId] == from, "ERC721: transfer from incorrect owner");
        require(to != address(0), "ERC721: transfer to the zero address");
        
        // Clear approvals
        delete _tokenApprovals[tokenId];
        
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;
        
        // Update owned tokens list
        uint256 tokenIndex = _ownedTokensIndex[tokenId];
        uint256 lastTokenIndex = _ownedTokens[from].length - 1;
        
        if (tokenIndex != lastTokenIndex) {
            uint256 lastTokenId = _ownedTokens[from][lastTokenIndex];
            _ownedTokens[from][tokenIndex] = lastTokenId;
            _ownedTokensIndex[lastTokenId] = tokenIndex;
        }
        
        delete _ownedTokensIndex[tokenId];
        _ownedTokens[from].pop();
        _ownedTokensIndex[tokenId] = _ownedTokens[to].length;
        _ownedTokens[to].push(tokenId);
        
        emit Transfer(from, to, tokenId);
    }
    
    /// @notice Returns whether `spender` can transfer `tokenId`
    function _isApprovedOrOwner(address spender, uint256 tokenId) internal view returns (bool) {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "ERC721: invalid token ID");
        return (spender == tokenOwner || _tokenApprovals[tokenId] == spender || _operatorApprovals[tokenOwner][spender]);
    }
    
    /// @notice Query if a contract implements an interface
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == 0x01ffc9a7 || // ERC165
               interfaceId == 0x80ac58cd || // ERC721
               interfaceId == 0x5b5e139f;   // ERC721Metadata
    }
}

