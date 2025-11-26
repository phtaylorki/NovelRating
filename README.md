# NovelRating - Privacy-Preserving Novel Rating Platform

A decentralized application (dApp) built with FHEVM technology that allows authors to publish novel chapters as NFTs and readers to rate them with encrypted scores. All rating calculations are performed on encrypted data, ensuring complete privacy for readers.

## 🎯 Features

- **Chapter Publishing**: Authors can publish novel chapters as NFTs with metadata
- **Encrypted Ratings**: Readers submit ratings (1-10) that are encrypted before being stored on-chain
- **Encrypted Statistics**: Rating calculations (sum, count, average) are performed entirely on encrypted data
- **Reward System**: High-rated chapters automatically receive rewards based on encrypted score comparisons
- **Privacy-Preserving Rankings**: Top chapters are ranked without revealing individual scores

## 🛠 Technology Stack

### Smart Contracts
- **Solidity**: ^0.8.27
- **FHEVM Solidity**: 0.9.1
- **Hardhat**: ^2.26.0
- **FHEVM Hardhat Plugin**: 0.3.0-1

### Frontend
- **Next.js**: ^15.4.2
- **React**: ^19.1.0
- **TypeScript**: ^5
- **FHEVM Relayer SDK**: 0.3.0-5
- **Ethers.js**: ^6.15.0
- **Tailwind CSS**: ^3.4.1

## 📖 Usage Guide

### For Authors

1. **Connect Wallet**: Click "Connect to MetaMask" and approve the connection
2. **Publish Chapter**: 
   - Enter chapter title
   - Enter content hash (IPFS/Arweave hash or content reference)
   - Click "Publish Chapter"
   - Confirm transaction in MetaMask
3. **View Your Chapters**: Your published chapters will appear in the chapters list

### For Readers

1. **Connect Wallet**: Ensure MetaMask is connected
2. **Browse Chapters**: View all published chapters
3. **Rate a Chapter**:
   - Select a chapter
   - Enter a rating (1-10)
   - Click "Submit Rating"
   - The rating will be encrypted before submission
   - Confirm transaction in MetaMask
4. **View Rankings**: Check the top-rated chapters (scores remain encrypted)

### Decrypting Ratings

1. **Select a Chapter**: Choose a chapter with ratings
2. **Click "Decrypt Statistics"**: 
   - This will decrypt the rating statistics (total, count, average)
   - Requires ACL permissions (automatically granted when you rate)
3. **View Results**: See the decrypted statistics

## 🔐 FHEVM Integration Details

### Encryption Process

1. **User Input**: Reader enters a rating (1-10)
2. **SDK Encryption**: Frontend uses Relayer SDK to encrypt the rating
3. **On-Chain Storage**: Encrypted value is stored as a ciphertext handle
4. **ACL Permissions**: Contract grants permissions for decryption

### Decryption Process

1. **Permission Check**: Verify user has ACL permissions
2. **Signature Generation**: Create EIP712 signature for decryption request
3. **Relayer Request**: Send decryption request to Zama Relayer
4. **Zero-Knowledge Proof**: Relayer generates ZK proof
5. **Gateway Verification**: Proof verified on Gateway chain
6. **Result Return**: Decrypted value returned to user

### ACL (Access Control List)

The contract uses FHEVM's ACL system to control who can decrypt data:

- **`FHE.allowThis()`**: Grants permission to the contract itself
- **`FHE.allow(user)`**: Grants permanent permission to a user
- **`FHE.allowTransient(user)`**: Grants temporary permission (current transaction only)

In NovelRating:
- Initial encrypted values grant permission to the contract
- When a user rates, they receive permission to decrypt that chapter's stats
- Contract can decrypt for reward calculations

## 📝 Contract Functions

### Chapter Management
- `publishChapter(title, contentHash)`: Publish a new chapter
- `getChapter(chapterId)`: Get chapter information
- `getChapterCount()`: Get total number of chapters

### Rating Functions
- `submitRating(chapterId, encryptedScore, inputProof)`: Submit encrypted rating
- `getRatingStats(chapterId)`: Get encrypted rating statistics
- `updateAverageScore(chapterId)`: Calculate and update average score
- `userHasRated(chapterId, user)`: Check if user has rated a chapter

### Reward Functions
- `checkAndDistributeReward(chapterId)`: Check eligibility and distribute reward
- `getRewardConfig()`: Get reward configuration
- `updateRewardConfig(...)`: Update reward settings (owner only)

### Ranking Functions
- `getTopChapters(topN)`: Get top N chapters by score
- `compareChapters(chapterId1, chapterId2)`: Compare two chapters' scores

## 📚 Key Concepts

### Encrypted Data Types

- `euint32`: 32-bit encrypted unsigned integer
- `externalEuint32`: External encrypted input type
- `ebool`: Encrypted boolean

### FHE Operations

- **Arithmetic**: `FHE.add()`, `FHE.sub()`, `FHE.mul()`, `FHE.div()`
- **Comparison**: `FHE.gt()`, `FHE.lt()`, `FHE.ge()`, `FHE.le()`, `FHE.eq()`
- **Type Conversion**: `FHE.asEuint32()`, `FHE.fromExternal()`
- **Decryption**: `FHE.decrypt()` (requires ACL permission)

### Score Scaling

Ratings are stored with 10x scaling internally:
- User input: 1-10
- Internal storage: 10-100 (scaled by 10)
- This allows for better precision in encrypted calculations

## ⚠️ Important Notes

1. **Score Range**: Ratings must be between 1-10. The contract validates this range.
2. **One Rating Per User**: Each user can only rate a chapter once.
3. **Reward Threshold**: Default threshold is 70 (7.0 average score). Can be updated by owner.
4. **Gas Costs**: FHE operations are gas-intensive. Test thoroughly before mainnet deployment.
5. **Decryption Permissions**: Users can only decrypt statistics for chapters they've rated (or if granted permission).

## 🐛 Troubleshooting

### Frontend Issues

1. **SDK Not Loading**: Check browser console for CDN errors. Ensure network connectivity.
2. **Decryption Fails**: Verify ACL permissions are set correctly. Check contract state.
3. **Transaction Fails**: Ensure sufficient gas and correct network (Sepolia for testing).

### Contract Issues

1. **Compilation Errors**: Check Solidity version compatibility (0.8.27)
2. **Deployment Fails**: Verify network configuration and account balance
3. **FHE Operations Fail**: Ensure FHEVM plugin is properly configured

## 📄 License

MIT

## 🙏 Acknowledgments

- Built with [Zama FHEVM](https://docs.zama.org/fhevm)
- Inspired by Zama's official FHEVM templates

## 🔗 Resources

- [FHEVM Documentation](https://docs.zama.org/fhevm)
- [Zama Protocol](https://zama.org/)
- [Relayer SDK Documentation](https://docs.zama.org/fhevm/relayer-sdk)

## 📧 Support

For issues and questions:
1. Check the documentation
2. Review Zama's official examples
3. Open an issue in the repository

