export function SkeletonDetail() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Hero Image */}
      <div className="w-full h-96 bg-gray-700 rounded-lg" />
      
      {/* Title and Meta */}
      <div className="space-y-4 px-4">
        <div className="h-8 bg-gray-700 rounded w-2/3" />
        <div className="flex gap-4">
          <div className="h-4 bg-gray-700 rounded w-24" />
          <div className="h-4 bg-gray-700 rounded w-32" />
          <div className="h-4 bg-gray-700 rounded w-20" />
        </div>
      </div>

      {/* Overview */}
      <div className="space-y-2 px-4">
        <div className="h-4 bg-gray-700 rounded w-full" />
        <div className="h-4 bg-gray-700 rounded w-full" />
        <div className="h-4 bg-gray-700 rounded w-3/4" />
      </div>

      {/* Cast Section */}
      <div className="px-4 space-y-4">
        <div className="h-6 bg-gray-700 rounded w-32" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="w-full aspect-square bg-gray-700 rounded" />
              <div className="h-3 bg-gray-700 rounded w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
