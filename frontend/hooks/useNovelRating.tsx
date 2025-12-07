"use client";

import { ethers } from "ethers";
import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FhevmInstance } from "@/fhevm/fhevmTypes";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";
import { NovelRatingABI } from "@/abi/NovelRatingABI";
import { NovelRatingAddresses } from "@/abi/NovelRatingAddresses";

// Types for contract info
type NovelRatingInfo = {
  abi: typeof NovelRatingABI;
  address?: `0x${string}`;
  chainId?: number;
};

function getNovelRatingByChainId(
  chainId: number | undefined
): NovelRatingInfo {
  if (!chainId) {
    return { abi: NovelRatingABI };
  }
  
  // Load address from generated addresses file
  const addressInfo = NovelRatingAddresses[chainId];
  
  return {
    abi: NovelRatingABI,
    chainId,
    address: addressInfo?.address,
  };
}

type Chapter = {
  chapterId: bigint;
  title: string;
  contentHash: string;
  author: string;
  timestamp: bigint;
  exists: boolean;
};

type RatingStats = {
  totalScore: string; // Encrypted handle (bytes32)
  ratingCount: number; // Plaintext count
  averageScore: string; // Encrypted handle (bytes32)
};

type DecryptedStats = {
  totalScore: bigint;
  ratingCount: number; // Plaintext
  averageScore: bigint;
};

type RewardNFT = {
  tokenId: bigint;
  chapterId: bigint;
  author: string;
  tokenURI: string;
  timestamp: bigint;
};

export const useNovelRating = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: RefObject<
    (ethersSigner: ethers.JsonRpcSigner | undefined) => boolean
  >;
}) => {
  const {
    instance,
    fhevmDecryptionSignatureStorage,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  } = parameters;

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [chapterCount, setChapterCount] = useState<bigint>(BigInt(0));
  const [ratingStats, setRatingStats] = useState<Record<number, RatingStats>>({});
  const [decryptedStats, setDecryptedStats] = useState<Record<number, DecryptedStats>>({});
  const [rewardNFTs, setRewardNFTs] = useState<RewardNFT[]>([]);
  const [message, setMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const novelRatingRef = useRef<NovelRatingInfo | undefined>(undefined);
  const isRefreshingRef = useRef<boolean>(false);

  const novelRating = useMemo(() => {
    const c = getNovelRatingByChainId(chainId);
    novelRatingRef.current = c;
    // Only show deployment not found message when:
    // 1. chainId is defined (not undefined)
    // 2. No address is configured for this chainId
    // Don't show message when chainId is undefined or address exists
    if (chainId !== undefined && !c.address) {
      setMessage(`✗ NovelRating contract not found on this network (Chain ID: ${chainId}). Please switch to a supported network.`);
    } else {
      // Clear message when chainId is undefined or address exists
      setMessage("");
    }
    return c;
  }, [chainId]);

  const canPublish = useMemo(() => {
    return (
      novelRating.address &&
      instance &&
      ethersSigner &&
      !isLoading
    );
  }, [novelRating.address, instance, ethersSigner, isLoading]);

  const canSubmitRating = useMemo(() => {
    return (
      novelRating.address &&
      instance &&
      ethersSigner &&
      !isLoading
    );
  }, [novelRating.address, instance, ethersSigner, isLoading]);

  const canDecrypt = useMemo(() => {
    return (
      novelRating.address &&
      instance &&
      ethersSigner &&
      !isLoading
    );
  }, [novelRating.address, instance, ethersSigner, isLoading]);

  const publishChapter = useCallback(
    async (title: string, contentHash: string) => {
      if (!novelRating.address || !ethersSigner || isLoading) return;

      setIsLoading(true);
      setMessage("Publishing chapter...");

      try {
        const contract = new ethers.Contract(
          novelRating.address,
          novelRating.abi,
          ethersSigner
        );

        const tx = await contract.publishChapter(title, contentHash);
        setMessage(`Transaction submitted, waiting for confirmation...`);

        const receipt = await tx.wait();
        if (receipt && receipt.status === 1) {
          setMessage(`✓ Chapter published successfully!`);
        } else {
          setMessage(`✗ Chapter publication failed. Please try again.`);
        }

        // Refresh chapters
        refreshChapters();
      } catch (error: any) {
        const errorMsg = error.message || "Unknown error occurred";
        setMessage(`✗ Error publishing chapter: ${errorMsg}`);
      } finally {
        setIsLoading(false);
      }
    },
    [novelRating, ethersSigner, isLoading]
  );

  const submitRating = useCallback(
    async (chapterId: number, score: number) => {
      if (
        !novelRating.address ||
        !instance ||
        !ethersSigner ||
        isLoading ||
        score < 1 ||
        score > 10
      ) {
        return;
      }

      setIsLoading(true);
      setMessage(`Encrypting and submitting your rating...`);

      try {
        // Create encrypted input
        const input = instance.createEncryptedInput(
          novelRating.address,
          await ethersSigner.getAddress()
        );

        // Add score (1-10)
        input.add32(BigInt(score));

        // Encrypt (CPU-intensive)
        await new Promise((resolve) => setTimeout(resolve, 100));
        const enc = await input.encrypt();

        // Call contract
        const contract = new ethers.Contract(
          novelRating.address,
          novelRating.abi,
          ethersSigner
        );

        const tx = await contract.submitRating(
          chapterId,
          enc.handles[0],
          enc.inputProof
        );

        setMessage(`Transaction submitted, waiting for confirmation...`);
        const receipt = await tx.wait();
        if (receipt && receipt.status === 1) {
          setMessage("✓ Rating submitted successfully!");
        } else {
          setMessage("✗ Rating submission failed. Please try again.");
        }

        // Update average score (now uses plaintext count, no parameters needed)
        await contract.updateAverageScore(chapterId);
        
        // Refresh rating stats
        await refreshRatingStats(chapterId);
      } catch (error: any) {
        const errorMsg = error.message || "Unknown error occurred";
        setMessage(`✗ Error submitting rating: ${errorMsg}`);
      } finally {
        setIsLoading(false);
      }
    },
    [novelRating, instance, ethersSigner, isLoading]
  );

  const refreshRatingStats = useCallback(
    async (chapterId: number) => {
      if (!novelRating.address || !ethersReadonlyProvider) {
        return;
      }

      try {
        const contract = new ethers.Contract(
          novelRating.address,
          novelRating.abi,
          ethersReadonlyProvider
        );

        const [totalScoreHandle, ratingCount, averageScoreHandle] =
          await contract.getRatingStats(chapterId);

        setRatingStats((prev) => ({
          ...prev,
          [chapterId]: {
            totalScore: totalScoreHandle,
            ratingCount: Number(ratingCount), // Plaintext
            averageScore: averageScoreHandle,
          },
        }));
      } catch (error: any) {
        console.error(`Error fetching rating stats for chapter ${chapterId}:`, error);
      }
    },
    [novelRating, ethersReadonlyProvider]
  );

  const decryptStats = useCallback(
    async (chapterId: number) => {
      if (!novelRating.address || !instance || isLoading) {
        return;
      }

      setIsLoading(true);
      setMessage("Decrypting average score, please wait...");

      try {
        // Get encrypted stats (ratingCount is plaintext, averageScore is publicly decryptable)
        const contract = new ethers.Contract(
          novelRating.address,
          novelRating.abi,
          ethersReadonlyProvider || ethersSigner
        );

        const [, ratingCount, averageScoreHandle] =
          await contract.getRatingStats(chapterId);

        // Decrypt averageScore using publicDecrypt (publicly decryptable, no ACL required)
        const averageScoreHandleStr =
          typeof averageScoreHandle === "string"
            ? averageScoreHandle
            : ethers.hexlify(averageScoreHandle);

        const averageScoreResults = await instance.publicDecrypt([
          averageScoreHandleStr,
        ]);

        // Access decrypted value from clearValues using handle as key (with 0x prefix)
        const averageScoreHandleKey = (
          averageScoreHandleStr.startsWith("0x")
            ? averageScoreHandleStr
            : `0x${averageScoreHandleStr}`
        ) as `0x${string}`;
        const averageScoreValue =
          averageScoreResults.clearValues[averageScoreHandleKey] as bigint;

        setDecryptedStats((prev) => ({
          ...prev,
          [chapterId]: {
            // totalScore is no longer decrypted on the frontend
            totalScore: BigInt(0),
            ratingCount: Number(ratingCount), // Plaintext, no decryption needed
            averageScore: averageScoreValue,
          },
        }));

        setMessage("✓ Average score decrypted successfully!");
      } catch (error: any) {
        const errorMsg = error.message || "Unknown error occurred";
        setMessage(`✗ Decryption error: ${errorMsg}`);
      } finally {
        setIsLoading(false);
      }
    },
    [novelRating, instance, ethersSigner, ethersReadonlyProvider, isLoading]
  );

  const claimReward = useCallback(
    async (chapterId: number) => {
      if (!novelRating.address || !instance || !ethersSigner || isLoading) {
        return;
      }

      setIsLoading(true);
      setMessage("Checking reward eligibility...");

      try {
        // First, decrypt averageScore to check if it meets threshold
        const stats = decryptedStats[chapterId];
        if (!stats) {
          setMessage("Please decrypt the statistics first before claiming a reward.");
          setIsLoading(false);
          return;
        }

        // Check if averageScore >= 80 (8.0 * 10)
        // Convert averageScore from bigint to number (it's stored as 10x scaled)
        const avgScore = Number(stats.averageScore);
        if (avgScore < 80) {
          setMessage(`✗ Average score ${(avgScore / 10).toFixed(1)} is below the required threshold of 8.0`);
          setIsLoading(false);
          return;
        }

        // Call claimReward with decrypted average score
        const contract = new ethers.Contract(
          novelRating.address,
          novelRating.abi,
          ethersSigner
        );

        const tx = await contract.claimReward(chapterId, avgScore);
        setMessage(`Transaction submitted, minting your reward NFT...`);
        const receipt = await tx.wait();
        if (receipt && receipt.status === 1) {
          setMessage("✓ Congratulations! Your reward NFT has been minted successfully!");
        } else {
          setMessage("✗ Reward claim failed. Please try again.");
        }
      } catch (error: any) {
        const errorMsg = error.message || "Unknown error occurred";
        setMessage(`✗ Error claiming reward: ${errorMsg}`);
      } finally {
        setIsLoading(false);
      }
    },
    [novelRating, instance, ethersSigner, decryptedStats, isLoading]
  );

  const refreshChapters = useCallback(async () => {
    if (!novelRating.address || !ethersReadonlyProvider || isRefreshingRef.current) {
      return;
    }

    isRefreshingRef.current = true;
    setIsLoading(true);

    try {
      const contract = new ethers.Contract(
        novelRating.address,
        novelRating.abi,
        ethersReadonlyProvider
      );

      const count = await contract.getChapterCount();
      setChapterCount(count);

      const chapterList: Chapter[] = [];
      const statsPromises: Promise<void>[] = [];
      
      for (let i = 1; i <= count; i++) {
        try {
          const chapter = await contract.getChapter(i);
          chapterList.push(chapter);
          
          // Refresh rating stats for each chapter
          statsPromises.push(
            (async () => {
              try {
                const [totalScoreHandle, ratingCount, averageScoreHandle] =
                  await contract.getRatingStats(i);
                setRatingStats((prev) => ({
                  ...prev,
                  [i]: {
                    totalScore: totalScoreHandle,
                    ratingCount: Number(ratingCount),
                    averageScore: averageScoreHandle,
                  },
                }));
              } catch {
                // Skip if stats don't exist
              }
            })()
          );
        } catch {
          // Skip if chapter doesn't exist
        }
      }

      setChapters(chapterList);
      
      // Wait for all stats to be fetched
      await Promise.all(statsPromises);
    } catch (error: any) {
      const errorMsg = error.message || "Unknown error occurred";
      setMessage(`✗ Error loading chapters: ${errorMsg}`);
    } finally {
      isRefreshingRef.current = false;
      setIsLoading(false);
    }
  }, [novelRating, ethersReadonlyProvider]);

  const refreshRewardNFTs = useCallback(
    async (userAddress?: string) => {
      if (!novelRating.address || !ethersReadonlyProvider) {
        return;
      }

      try {
        const contract = new ethers.Contract(
          novelRating.address,
          novelRating.abi,
          ethersReadonlyProvider
        );

        // Get user address from signer if not provided
        let address = userAddress;
        if (!address && ethersSigner) {
          address = await ethersSigner.getAddress();
        }

        if (!address) {
          setRewardNFTs([]);
          return;
        }

        // Get balance of NFTs owned by user
        const balance = await contract.balanceOf(address);
        const balanceNum = Number(balance);

        if (balanceNum === 0) {
          setRewardNFTs([]);
          return;
        }

        // Get all token IDs owned by user
        const tokenIds = await contract.tokensOfOwner(address);

        // Fetch NFT info for each token
        const nftPromises = tokenIds.map(async (tokenId: bigint) => {
          try {
            // Get rewardNFTs mapping value (returns RewardNFTInfo struct)
            const nftInfo = await contract.rewardNFTs(tokenId);
            
            return {
              tokenId,
              chapterId: nftInfo.chapterId,
              author: nftInfo.author,
              tokenURI: nftInfo.tokenURI,
              timestamp: nftInfo.timestamp,
            } as RewardNFT;
          } catch (error) {
            console.error(`Error fetching NFT info for token ${tokenId}:`, error);
            return null;
          }
        });

        const nfts = (await Promise.all(nftPromises)).filter(
          (nft): nft is RewardNFT => nft !== null
        );

        setRewardNFTs(nfts);
      } catch (error: any) {
        console.error("Error refreshing reward NFTs:", error);
        setRewardNFTs([]);
      }
    },
    [novelRating, ethersReadonlyProvider, ethersSigner]
  );

  // Auto-refresh chapters on mount
  useEffect(() => {
    if (novelRating.address && ethersReadonlyProvider) {
      refreshChapters();
    }
  }, [novelRating.address, ethersReadonlyProvider, refreshChapters]);

  // Auto-refresh NFTs when address changes
  useEffect(() => {
    if (novelRating.address && ethersReadonlyProvider && ethersSigner) {
      refreshRewardNFTs();
    }
  }, [novelRating.address, ethersReadonlyProvider, ethersSigner, refreshRewardNFTs]);

  return {
    contractAddress: novelRating.address,
    canPublish,
    canSubmitRating,
    canDecrypt,
    publishChapter,
    submitRating,
    decryptStats,
    claimReward,
    refreshChapters,
    refreshRatingStats,
    refreshRewardNFTs,
    chapters,
    chapterCount,
    ratingStats,
    decryptedStats,
    rewardNFTs,
    message,
    isLoading,
  };
};

