export function SkeletonCard() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="w-full aspect-video bg-gray-700 rounded-lg" />
      <div className="space-y-2 px-2">
        <div className="h-4 bg-gray-700 rounded w-3/4" />
        <div className="h-3 bg-gray-700 rounded w-1/2" />
      </div>
    </div>
  );
}
