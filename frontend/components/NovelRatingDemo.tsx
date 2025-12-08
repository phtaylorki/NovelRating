"use client";

import { useState } from "react";
import { useNovelRating } from "@/hooks/useNovelRating";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";

type ModalType = 'rate' | 'stats' | 'claim' | null;

export const NovelRatingDemo = () => {
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const {
    provider,
    chainId,
    accounts,
    isConnected,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  } = useMetaMaskEthersSigner();

  const { instance: fhevmInstance, status: fhevmStatus } = useFhevm({
    provider,
    chainId,
    initialMockChains: { 31337: "http://localhost:8545" },
    enabled: true,
  });

  const novelRating = useNovelRating({
    instance: fhevmInstance,
    fhevmDecryptionSignatureStorage,
    eip1193Provider: provider,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  });

  const [activeTab, setActiveTab] = useState<'publish' | 'chapters' | 'nfts'>('chapters');
  const [chapterTitle, setChapterTitle] = useState("");
  const [contentHash, setContentHash] = useState("");
  const [selectedChapterId, setSelectedChapterId] = useState<number | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [searchQuery, setSearchQuery] = useState("");
  const [modalType, setModalType] = useState<ModalType>(null);

  const getStatusColor = (status: string) => {
    if (status === "ready") return "#2ecc71";
    if (status === "loading") return "#f39c12";
    return "#e94560";
  };

  const openModal = (type: ModalType, chapterId: number) => {
    setSelectedChapterId(chapterId);
    setModalType(type);
    if (type === 'stats') {
      novelRating.refreshRatingStats(chapterId);
    }
  };

  const closeModal = () => {
    setModalType(null);
  };

  if (!isConnected) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '50vh' }}>
        <div 
          className="text-center p-12 rounded-2xl shadow-2xl" 
          style={{ backgroundColor: '#16213e', border: '2px solid #0f3460' }}
        >
          <div className="mb-6">
            <svg 
              className="mx-auto" 
              width="80" 
              height="80" 
              viewBox="0 0 80 80" 
              fill="none"
            >
              <circle cx="40" cy="40" r="38" stroke="#e94560" strokeWidth="4"/>
              <path 
                d="M25 40L35 50L55 30" 
                stroke="#e94560" 
                strokeWidth="4" 
                strokeLinecap="round" 
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h2 className="text-3xl font-bold mb-4" style={{ color: '#f1f1f1' }}>
            Connect Your Wallet
          </h2>
          <p className="mb-8 text-lg" style={{ color: '#a0a0a0' }}>
            Please connect MetaMask to access the Novel Rating Platform
          </p>
          <button
            onClick={() => {
              if (provider && "request" in provider) {
                provider.request({ method: "eth_requestAccounts" });
              }
            }}
            className="px-8 py-4 rounded-xl font-semibold text-lg transition-all hover:scale-105 active:scale-95"
            style={{ 
              backgroundColor: '#e94560', 
              color: '#f1f1f1',
              boxShadow: '0 4px 6px rgba(233, 69, 96, 0.3)'
            }}
          >
            Connect MetaMask
          </button>
        </div>
      </div>
    );
  }

  const selectedChapter = selectedChapterId 
    ? novelRating.chapters.find(c => Number(c.chapterId) === selectedChapterId)
    : null;

  const currentAccount = accounts?.[0]?.toLowerCase();

  return (
    <div className="space-y-6">
      {/* Status Bar */}
      <div 
        className="p-6 rounded-xl shadow-lg" 
        style={{ backgroundColor: '#16213e', border: '1px solid #0f3460' }}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <p className="text-sm font-medium mb-1" style={{ color: '#a0a0a0' }}>
              FHEVM Status
            </p>
            <div className="flex items-center">
              <div 
                className="w-2 h-2 rounded-full mr-2" 
                style={{ backgroundColor: getStatusColor(fhevmStatus) }}
              />
              <p className="font-semibold capitalize" style={{ color: '#f1f1f1' }}>
                {fhevmStatus}
              </p>
            </div>
          </div>
          <div>
            <p className="text-sm font-medium mb-1" style={{ color: '#a0a0a0' }}>
              Network
            </p>
            <p className="font-semibold" style={{ color: '#f1f1f1' }}>
              Chain {chainId}
            </p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1" style={{ color: '#a0a0a0' }}>
              Account
            </p>
            <p className="font-mono text-sm truncate" style={{ color: '#f1f1f1' }}>
              {accounts?.[0]?.slice(0, 6)}...{accounts?.[0]?.slice(-4)}
            </p>
          </div>
          <div>
            <p className="text-sm font-medium mb-1" style={{ color: '#a0a0a0' }}>
              Contract
            </p>
            <p className="font-mono text-sm truncate" style={{ color: '#f1f1f1' }}>
              {novelRating.contractAddress 
                ? `${novelRating.contractAddress.slice(0, 6)}...${novelRating.contractAddress.slice(-4)}`
                : "Not deployed"}
            </p>
          </div>
        </div>
        
        {novelRating.message && (
          <div 
            className="mt-4 p-4 rounded-lg" 
            style={{ 
              backgroundColor: '#0f3460',
              borderLeft: '4px solid #3498db'
            }}
          >
            <p style={{ color: '#f1f1f1' }}>{novelRating.message}</p>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div 
        className="flex space-x-2 p-2 rounded-xl" 
        style={{ backgroundColor: '#16213e', border: '1px solid #0f3460' }}
      >
        <button
          onClick={() => setActiveTab('chapters')}
          className="flex-1 px-6 py-3 rounded-lg font-semibold transition-all"
          style={{
            backgroundColor: activeTab === 'chapters' ? '#e94560' : 'transparent',
            color: activeTab === 'chapters' ? '#f1f1f1' : '#a0a0a0',
          }}
        >
          Published Chapters
        </button>
        <button
          onClick={() => setActiveTab('publish')}
          className="flex-1 px-6 py-3 rounded-lg font-semibold transition-all"
          style={{
            backgroundColor: activeTab === 'publish' ? '#e94560' : 'transparent',
            color: activeTab === 'publish' ? '#f1f1f1' : '#a0a0a0',
          }}
        >
          Publish New Chapter
        </button>
        <button
          onClick={() => setActiveTab('nfts')}
          className="flex-1 px-6 py-3 rounded-lg font-semibold transition-all"
          style={{
            backgroundColor: activeTab === 'nfts' ? '#e94560' : 'transparent',
            color: activeTab === 'nfts' ? '#f1f1f1' : '#a0a0a0',
          }}
        >
          My Reward NFTs
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'publish' && (
        <div 
          className="p-8 rounded-xl shadow-lg" 
          style={{ backgroundColor: '#16213e', border: '1px solid #0f3460' }}
        >
          <div className="flex items-center mb-6">
            <div 
              className="w-10 h-10 rounded-lg flex items-center justify-center mr-3"
              style={{ backgroundColor: '#0f3460' }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M12 4V20M4 12H20" stroke="#e94560" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </div>
            <h2 className="text-2xl font-bold" style={{ color: '#f1f1f1' }}>
              Publish New Chapter
            </h2>
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: '#a0a0a0' }}>
                Chapter Title
              </label>
              <input
                type="text"
                placeholder="Enter your chapter title..."
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                className="w-full p-3 rounded-lg border-2 transition-colors focus:outline-none"
                style={{ 
                  backgroundColor: '#0f3460',
                  borderColor: '#0f3460',
                  color: '#f1f1f1',
                }}
                onFocus={(e) => e.target.style.borderColor = '#e94560'}
                onBlur={(e) => e.target.style.borderColor = '#0f3460'}
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: '#a0a0a0' }}>
                Content / Hash
              </label>
              <input
                type="text"
                placeholder="Enter chapter content or hash..."
                value={contentHash}
                onChange={(e) => setContentHash(e.target.value)}
                className="w-full p-3 rounded-lg border-2 transition-colors focus:outline-none"
                style={{ 
                  backgroundColor: '#0f3460',
                  borderColor: '#0f3460',
                  color: '#f1f1f1',
                }}
                onFocus={(e) => e.target.style.borderColor = '#e94560'}
                onBlur={(e) => e.target.style.borderColor = '#0f3460'}
              />
            </div>
            
            <button
              onClick={() => {
                novelRating.publishChapter(chapterTitle, contentHash);
                setChapterTitle("");
                setContentHash("");
              }}
              disabled={!novelRating.canPublish || !chapterTitle || !contentHash}
              className="px-6 py-3 rounded-lg font-semibold transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              style={{ 
                backgroundColor: '#2ecc71',
                color: '#f1f1f1',
                boxShadow: '0 4px 6px rgba(46, 204, 113, 0.3)'
              }}
            >
              Publish Chapter
            </button>
          </div>
        </div>
      )}

      {activeTab === 'chapters' && (
        <div 
          className="p-8 rounded-xl shadow-lg" 
          style={{ backgroundColor: '#16213e', border: '1px solid #0f3460' }}
        >
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <div 
                className="w-10 h-10 rounded-lg flex items-center justify-center mr-3"
                style={{ backgroundColor: '#0f3460' }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path d="M4 6H20M4 12H20M4 18H20" stroke="#e94560" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </div>
              <h2 className="text-2xl font-bold" style={{ color: '#f1f1f1' }}>
                Published Chapters
              </h2>
            </div>
            
            <button
              onClick={novelRating.refreshChapters}
              className="px-4 py-2 rounded-lg font-medium transition-all hover:scale-105 active:scale-95"
              style={{ 
                backgroundColor: '#0f3460',
                color: '#f1f1f1'
              }}
            >
              Refresh
            </button>
          </div>
          
          <div className="mb-6">
            <input
              type="text"
              placeholder="Search by title or chapter ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full p-3 rounded-lg border-2 transition-colors focus:outline-none"
              style={{ 
                backgroundColor: '#0f3460',
                borderColor: '#0f3460',
                color: '#f1f1f1',
              }}
              onFocus={(e) => e.target.style.borderColor = '#e94560'}
              onBlur={(e) => e.target.style.borderColor = '#0f3460'}
            />
          </div>
          
          <div className="space-y-3">
            {novelRating.chapters
              .filter((chapter) => {
                if (!searchQuery.trim()) return true;
                const query = searchQuery.toLowerCase().trim();
                const chapterIdStr = chapter.chapterId.toString();
                const titleLower = chapter.title.toLowerCase();
                return (
                  titleLower.includes(query) || chapterIdStr.includes(query)
                );
              })
              .map((chapter) => {
                const chapterId = Number(chapter.chapterId);
                const isAuthor = currentAccount === chapter.author.toLowerCase();
                const stats = novelRating.ratingStats[chapterId];
                
                return (
                  <div
                    key={chapter.chapterId}
                    className="p-5 rounded-lg transition-all"
                    style={{ 
                      backgroundColor: '#1a1a2e',
                      border: '2px solid #0f3460'
                    }}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex-1">
                        <h3 className="text-lg font-bold mb-1" style={{ color: '#f1f1f1' }}>
                          {chapter.title}
                        </h3>
                        <p className="text-sm mb-2" style={{ color: '#a0a0a0' }}>
                          Author: {chapter.author.slice(0, 6)}...{chapter.author.slice(-4)}
                        </p>
                      </div>
                      <span 
                        className="px-3 py-1 rounded-full text-sm font-medium"
                        style={{ backgroundColor: '#0f3460', color: '#e94560' }}
                      >
                        #{chapter.chapterId.toString()}
                      </span>
                    </div>
                    
                    {stats && (
                      <div className="mb-3 flex items-center space-x-4">
                        <div 
                          className="px-3 py-1 rounded-lg text-sm font-medium"
                          style={{ backgroundColor: '#0f3460', color: '#f1f1f1' }}
                        >
                          {stats.ratingCount} ratings
                        </div>
                      </div>
                    )}
                    
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => openModal('rate', chapterId)}
                        disabled={!novelRating.canSubmitRating}
                        className="px-4 py-2 rounded-lg font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ 
                          backgroundColor: '#e94560',
                          color: '#f1f1f1',
                        }}
                      >
                        Rate Chapter
                      </button>
                      
                      <button
                        onClick={() => openModal('stats', chapterId)}
                        disabled={!novelRating.canDecrypt}
                        className="px-4 py-2 rounded-lg font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ 
                          backgroundColor: '#f39c12',
                          color: '#f1f1f1',
                        }}
                      >
                        View Statistics
                      </button>
                      
                      {isAuthor && (
                        <button
                          onClick={() => openModal('claim', chapterId)}
                          disabled={!novelRating.canDecrypt || novelRating.isLoading}
                          className="px-4 py-2 rounded-lg font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{ 
                            backgroundColor: '#2ecc71',
                            color: '#f1f1f1',
                          }}
                        >
                          Claim Reward
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            
            {novelRating.chapters.filter((chapter) => {
              if (!searchQuery.trim()) return false;
              const query = searchQuery.toLowerCase().trim();
              const chapterIdStr = chapter.chapterId.toString();
              const titleLower = chapter.title.toLowerCase();
              return titleLower.includes(query) || chapterIdStr.includes(query);
            }).length === 0 && searchQuery.trim() && (
              <div className="text-center py-12">
                <p className="text-lg" style={{ color: '#a0a0a0' }}>
                  No chapters found matching your search
                </p>
              </div>
            )}
            
            {novelRating.chapters.length === 0 && (
              <div className="text-center py-12">
                <p className="text-lg" style={{ color: '#a0a0a0' }}>
                  No chapters published yet
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'nfts' && (
        <div 
          className="p-8 rounded-xl shadow-lg" 
          style={{ backgroundColor: '#16213e', border: '1px solid #0f3460' }}
        >
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <div 
                className="w-10 h-10 rounded-lg flex items-center justify-center mr-3"
                style={{ backgroundColor: '#0f3460' }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="3" width="18" height="18" rx="2" stroke="#e94560" strokeWidth="2"/>
                  <path d="M9 9L15 15M15 9L9 15" stroke="#e94560" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </div>
              <h2 className="text-2xl font-bold" style={{ color: '#f1f1f1' }}>
                My Reward NFTs
              </h2>
            </div>
            
            <button
              onClick={() => novelRating.refreshRewardNFTs()}
              disabled={novelRating.isLoading}
              className="px-4 py-2 rounded-lg font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
              style={{ 
                backgroundColor: '#0f3460',
                color: '#f1f1f1'
              }}
            >
              Refresh
            </button>
          </div>
          
          {novelRating.rewardNFTs.length === 0 ? (
            <div className="text-center py-12">
              <div className="mb-4 opacity-50">
                <svg className="mx-auto" width="80" height="80" viewBox="0 0 80 80" fill="none">
                  <rect x="10" y="10" width="60" height="60" rx="4" stroke="#a0a0a0" strokeWidth="2"/>
                  <path d="M30 30L50 50M50 30L30 50" stroke="#a0a0a0" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </div>
              <p className="text-lg mb-2" style={{ color: '#a0a0a0' }}>
                No reward NFTs found
              </p>
              <p className="text-sm" style={{ color: '#a0a0a0' }}>
                Achieve an average score of 8.0 or higher to earn rewards
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm" style={{ color: '#a0a0a0' }}>
                You own {novelRating.rewardNFTs.length} reward NFT{novelRating.rewardNFTs.length !== 1 ? 's' : ''}
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {novelRating.rewardNFTs.map((nft) => {
                  const chapter = novelRating.chapters.find(
                    (c) => c.chapterId === nft.chapterId
                  );
                  const mintDate = new Date(Number(nft.timestamp) * 1000);
                  
                  return (
                    <div
                      key={nft.tokenId.toString()}
                      className="p-5 rounded-lg transition-all hover:scale-[1.02]"
                      style={{ 
                        backgroundColor: '#0f3460',
                        border: '2px solid #e94560'
                      }}
                    >
                      <div className="space-y-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="text-xs font-medium mb-1" style={{ color: '#a0a0a0' }}>
                              Token ID
                            </p>
                            <p className="text-lg font-bold" style={{ color: '#f1f1f1' }}>
                              #{nft.tokenId.toString()}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs font-medium mb-1" style={{ color: '#a0a0a0' }}>
                              Chapter
                            </p>
                            <p 
                              className="text-lg font-bold px-2 py-1 rounded"
                              style={{ backgroundColor: '#16213e', color: '#e94560' }}
                            >
                              #{nft.chapterId.toString()}
                            </p>
                          </div>
                        </div>
                        
                        {chapter && (
                          <div>
                            <p className="text-xs font-medium mb-1" style={{ color: '#a0a0a0' }}>
                              Chapter Title
                            </p>
                            <p className="font-medium truncate" style={{ color: '#f1f1f1' }}>
                              {chapter.title}
                            </p>
                          </div>
                        )}
                        
                        <div>
                          <p className="text-xs font-medium mb-1" style={{ color: '#a0a0a0' }}>
                            Minted On
                          </p>
                          <p className="text-sm" style={{ color: '#f1f1f1' }}>
                            {mintDate.toLocaleDateString()} at {mintDate.toLocaleTimeString()}
                          </p>
                        </div>
                        
                        <div>
                          <p className="text-xs font-medium mb-1" style={{ color: '#a0a0a0' }}>
                            Token URI
                          </p>
                          <a
                            href={nft.tokenURI}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs truncate block transition-colors"
                            style={{ color: '#3498db' }}
                            onMouseEnter={(e) => e.currentTarget.style.color = '#e94560'}
                            onMouseLeave={(e) => e.currentTarget.style.color = '#3498db'}
                            title={nft.tokenURI}
                          >
                            View Metadata →
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Overlay */}
      {modalType && selectedChapterId && selectedChapter && (
        <div 
          className="fixed inset-0 flex items-center justify-center z-50"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.7)' }}
          onClick={closeModal}
        >
          <div 
            className="max-w-2xl w-full mx-4 p-8 rounded-xl shadow-2xl max-h-[80vh] overflow-y-auto"
            style={{ backgroundColor: '#16213e', border: '2px solid #0f3460' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold" style={{ color: '#f1f1f1' }}>
                {modalType === 'rate' && 'Rate Chapter'}
                {modalType === 'stats' && 'Chapter Statistics'}
                {modalType === 'claim' && 'Claim Reward NFT'}
              </h2>
              <button
                onClick={closeModal}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:scale-110"
                style={{ backgroundColor: '#0f3460', color: '#f1f1f1' }}
              >
                ✕
              </button>
            </div>

            <div 
              className="mb-4 p-4 rounded-lg"
              style={{ backgroundColor: '#0f3460' }}
            >
              <p className="text-sm" style={{ color: '#a0a0a0' }}>Chapter</p>
              <p className="font-semibold" style={{ color: '#f1f1f1' }}>{selectedChapter.title}</p>
            </div>

            {/* Rate Chapter Modal */}
            {modalType === 'rate' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-3" style={{ color: '#a0a0a0' }}>
                    Your Rating (1-10)
                  </label>
                  
                  <div className="flex items-center space-x-4">
                    <input
                      type="range"
                      min="1"
                      max="10"
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="flex-1"
                      style={{
                        accentColor: '#e94560'
                      }}
                    />
                    <div 
                      className="w-16 h-16 rounded-xl flex items-center justify-center text-2xl font-bold"
                      style={{ backgroundColor: '#0f3460', color: '#e94560' }}
                    >
                      {rating}
                    </div>
                  </div>
                </div>
                
                <button
                  onClick={() => {
                    novelRating.submitRating(selectedChapterId, rating);
                    closeModal();
                  }}
                  disabled={!novelRating.canSubmitRating}
                  className="w-full px-6 py-3 rounded-lg font-semibold transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  style={{ 
                    backgroundColor: '#e94560',
                    color: '#f1f1f1',
                    boxShadow: '0 4px 6px rgba(233, 69, 96, 0.3)'
                  }}
                >
                  Submit Private Rating
                </button>
              </div>
            )}

            {/* Statistics Modal */}
            {modalType === 'stats' && (
              <div className="space-y-4">
                {novelRating.ratingStats[selectedChapterId] && (
                  <div 
                    className="p-5 rounded-lg"
                    style={{ backgroundColor: '#0f3460' }}
                  >
                    <p className="text-sm mb-1" style={{ color: '#a0a0a0' }}>
                      Total Ratings Received
                    </p>
                    <p className="text-3xl font-bold" style={{ color: '#f1f1f1' }}>
                      {novelRating.ratingStats[selectedChapterId].ratingCount}
                    </p>
                  </div>
                )}
                
                <button
                  onClick={() => {
                    novelRating.refreshRatingStats(selectedChapterId);
                    novelRating.decryptStats(selectedChapterId);
                  }}
                  disabled={!novelRating.canDecrypt}
                  className="w-full px-6 py-3 rounded-lg font-semibold transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  style={{ 
                    backgroundColor: '#f39c12',
                    color: '#f1f1f1',
                    boxShadow: '0 4px 6px rgba(243, 156, 18, 0.3)'
                  }}
                >
                  Decrypt Average Score
                </button>
                
                {novelRating.decryptedStats[selectedChapterId] && (
                  <div 
                    className="p-5 rounded-lg space-y-3"
                    style={{ backgroundColor: '#0f3460' }}
                  >
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#a0a0a0' }}>
                        Number of Ratings
                      </p>
                      <p className="text-2xl font-bold" style={{ color: '#f1f1f1' }}>
                        {novelRating.decryptedStats[selectedChapterId].ratingCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm mb-1" style={{ color: '#a0a0a0' }}>
                        Average Score
                      </p>
                      <p className="text-4xl font-bold" style={{ color: '#2ecc71' }}>
                        {(Number(novelRating.decryptedStats[selectedChapterId].averageScore) / 10).toFixed(1)} / 10
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Claim Reward Modal */}
            {modalType === 'claim' && (
              <div className="space-y-4">
                <div 
                  className="p-5 rounded-lg"
                  style={{ backgroundColor: '#0f3460' }}
                >
                  <p style={{ color: '#a0a0a0' }}>
                    Chapter authors can claim a reward NFT when their chapter achieves an average score of 8.0 or higher.
                  </p>
                </div>
                
                {novelRating.decryptedStats[selectedChapterId] && (
                  <div 
                    className="p-5 rounded-lg"
                    style={{ 
                      backgroundColor: '#0f3460',
                      borderLeft: `4px solid ${
                        (Number(novelRating.decryptedStats[selectedChapterId].averageScore) / 10) >= 8.0 
                          ? '#2ecc71' 
                          : '#e94560'
                      }`
                    }}
                  >
                    <p className="text-sm mb-2" style={{ color: '#a0a0a0' }}>
                      Current Average Score
                    </p>
                    <p className="text-3xl font-bold" style={{ color: '#f1f1f1' }}>
                      {(Number(novelRating.decryptedStats[selectedChapterId].averageScore) / 10).toFixed(1)} / 8.0
                    </p>
                    <p className="text-sm mt-2" style={{ 
                      color: (Number(novelRating.decryptedStats[selectedChapterId].averageScore) / 10) >= 8.0 
                        ? '#2ecc71' 
                        : '#e94560'
                    }}>
                      {(Number(novelRating.decryptedStats[selectedChapterId].averageScore) / 10) >= 8.0 
                        ? '✓ Eligible for reward!' 
                        : '✗ Not yet eligible'}
                    </p>
                  </div>
                )}

                {!novelRating.decryptedStats[selectedChapterId] && (
                  <div 
                    className="p-5 rounded-lg"
                    style={{ backgroundColor: '#0f3460' }}
                  >
                    <p style={{ color: '#a0a0a0' }}>
                      Please decrypt the statistics first to check eligibility.
                    </p>
                  </div>
                )}
                
                <button
                  onClick={() => {
                    novelRating.claimReward(selectedChapterId);
                    setTimeout(() => {
                      novelRating.refreshRewardNFTs();
                      closeModal();
                    }, 3000);
                  }}
                  disabled={!novelRating.canDecrypt || novelRating.isLoading}
                  className="w-full px-6 py-3 rounded-lg font-semibold transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                  style={{ 
                    backgroundColor: '#2ecc71',
                    color: '#f1f1f1',
                    boxShadow: '0 4px 6px rgba(46, 204, 113, 0.3)'
                  }}
                >
                  Claim Reward NFT
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
