import Header from '@/components/header';

export default function DetailLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="w-full animate-pulse" aria-busy="true" aria-label="Loading title details">
        <div className="relative h-[340px] sm:h-[420px] w-full overflow-hidden bg-muted/40">
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/35 to-background" />
        </div>

        <div className="container mx-auto px-4 -mt-28 sm:-mt-36 relative z-10 pb-12 space-y-8">
          <div className="h-8 w-20 rounded-md bg-muted/60" />

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 sm:gap-8">
            <div className="md:col-span-1">
              <div className="rounded-xl bg-muted/70 w-44 sm:w-56 md:w-full mx-auto aspect-[2/3] border border-border/60" />
            </div>

            <div className="md:col-span-3 space-y-6">
              <div className="space-y-3">
                <div className="h-10 w-2/3 rounded-lg bg-muted/70" />
                <div className="h-5 w-1/2 rounded-md bg-muted/50" />
                <div className="flex flex-wrap gap-2 pt-1">
                  <div className="h-6 w-14 rounded-md bg-muted/60" />
                  <div className="h-6 w-16 rounded-md bg-muted/60" />
                  <div className="h-6 w-24 rounded-md bg-muted/60" />
                  <div className="h-6 w-20 rounded-md bg-muted/60" />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <div className="h-11 w-36 rounded-lg bg-muted/70" />
                <div className="h-11 w-28 rounded-lg bg-muted/50" />
                <div className="h-11 w-28 rounded-lg bg-muted/50" />
                <div className="h-11 w-36 rounded-lg bg-muted/50" />
              </div>

              <div className="rounded-xl border border-border bg-card p-6 space-y-4">
                <div className="h-6 w-40 rounded bg-muted/60" />
                <div className="space-y-2">
                  <div className="h-4 w-full rounded bg-muted/50" />
                  <div className="h-4 w-full rounded bg-muted/50" />
                  <div className="h-4 w-4/5 rounded bg-muted/50" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
