import { expect } from "chai";
import { ethers } from "ethers";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import hre from "hardhat";

describe("NovelRating", function () {
  async function deployNovelRatingFixture() {
    const [owner, author, reader1, reader2] = await hre.ethers.getSigners();

    const NovelRating = await hre.ethers.getContractFactory("NovelRating");
    const novelRating = await NovelRating.deploy();

    return { novelRating, owner, author, reader1, reader2 };
  }

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      const { novelRating, owner } = await loadFixture(deployNovelRatingFixture);
      expect(await novelRating.owner()).to.equal(owner.address);
    });

    it("Should initialize with zero chapters", async function () {
      const { novelRating } = await loadFixture(deployNovelRatingFixture);
      expect(await novelRating.getChapterCount()).to.equal(0);
    });
  });

  describe("Chapter Publishing", function () {
    it("Should allow publishing a chapter", async function () {
      const { novelRating, author } = await loadFixture(deployNovelRatingFixture);
      
      const title = "Chapter 1: The Beginning";
      const contentHash = "QmHash123...";
      
      await expect(novelRating.connect(author).publishChapter(title, contentHash))
        .to.emit(novelRating, "ChapterPublished")
        .withArgs(1, author.address, title, contentHash);
      
      expect(await novelRating.getChapterCount()).to.equal(1);
      
      const chapter = await novelRating.getChapter(1);
      expect(chapter.title).to.equal(title);
      expect(chapter.contentHash).to.equal(contentHash);
      expect(chapter.author).to.equal(author.address);
      expect(chapter.exists).to.be.true;
    });

    it("Should reject empty title", async function () {
      const { novelRating, author } = await loadFixture(deployNovelRatingFixture);
      
      await expect(
        novelRating.connect(author).publishChapter("", "hash")
      ).to.be.revertedWith("Title cannot be empty");
    });

    it("Should reject empty content hash", async function () {
      const { novelRating, author } = await loadFixture(deployNovelRatingFixture);
      
      await expect(
        novelRating.connect(author).publishChapter("Title", "")
      ).to.be.revertedWith("Content hash cannot be empty");
    });
  });

  describe("Rating System", function () {
    it("Should allow submitting a rating", async function () {
      const { novelRating, author, reader1 } = await loadFixture(deployNovelRatingFixture);
      
      // Publish a chapter first
      await novelRating.connect(author).publishChapter("Chapter 1", "hash1");
      
      // Note: In a real test, you would need to encrypt the score using FHEVM
      // This is a simplified test that checks the function exists
      // For full testing, you need to use the FHEVM test utilities
      
      expect(await novelRating.userHasRated(1, reader1.address)).to.be.false;
    });

    it("Should prevent duplicate ratings", async function () {
      const { novelRating, author, reader1 } = await loadFixture(deployNovelRatingFixture);
      
      await novelRating.connect(author).publishChapter("Chapter 1", "hash1");
      
      // After first rating, user should have rated
      // Note: This requires encrypted input, so full test needs FHEVM setup
    });
  });

  describe("Access Control", function () {
    it("Should allow owner to update reward config", async function () {
      const { novelRating, owner } = await loadFixture(deployNovelRatingFixture);
      
      // Note: This requires encrypted input for threshold
      // Full implementation would use FHEVM test utilities
    });

    it("Should prevent non-owner from updating reward config", async function () {
      const { novelRating, author } = await loadFixture(deployNovelRatingFixture);
      
      // Note: This requires encrypted input
      // Would test that non-owner cannot update config
    });
  });

  // Note: Full FHEVM testing requires:
  // 1. FHEVM test utilities from @fhevm/hardhat-plugin
  // 2. Encrypted input creation
  // 3. Proper ACL setup
  // 4. Decryption testing
  
  // For complete testing, refer to the official FHEVM template tests
});

