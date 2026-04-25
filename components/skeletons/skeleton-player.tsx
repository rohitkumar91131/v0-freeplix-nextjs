export function SkeletonPlayer() {
  return (
    <div className="min-h-screen bg-black flex flex-col animate-pulse">
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-black/50 border-b border-gray-800">
        <div className="h-10 bg-gray-700 rounded w-24" />
        <div className="h-7 bg-gray-700 rounded w-1/3 mx-4" />
      </div>

      {/* Player Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-6xl space-y-6">
          {/* Video Player */}
          <div className="w-full rounded-lg overflow-hidden">
            <div className="w-full h-96 md:h-[600px] bg-gray-700 rounded-lg" />
          </div>

          {/* Description */}
          <div className="text-white space-y-4">
            <div className="h-6 bg-gray-700 rounded w-24" />
            <div className="space-y-2">
              <div className="h-4 bg-gray-700 rounded w-full" />
              <div className="h-4 bg-gray-700 rounded w-full" />
              <div className="h-4 bg-gray-700 rounded w-3/4" />
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-gray-700">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 bg-gray-700 rounded w-16" />
                  <div className="h-5 bg-gray-700 rounded w-20" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
