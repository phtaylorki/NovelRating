"use client";

import { NovelRatingDemo } from "@/components/NovelRatingDemo";

export default function Home() {
  return (
    <main className="min-h-screen" style={{ backgroundColor: '#1a1a2e' }}>
      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="text-center mb-12 pt-8">
          <h1 className="text-5xl font-extrabold mb-4" style={{ color: '#f1f1f1' }}>
            Novel Rating Platform
          </h1>
          <p className="text-xl" style={{ color: '#a0a0a0' }}>
            Privacy-Preserving Chapter Ratings with FHE Technology
          </p>
        </div>
        <NovelRatingDemo />
      </div>
    </main>
  );
}

