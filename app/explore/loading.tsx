export default function ExploreLoading() {
  return (
    <main className="container-page min-h-[70vh] py-10">
      <div className="h-8 w-56 animate-pulse rounded-xl bg-[#F3E5DC]" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="overflow-hidden rounded-[24px] border border-[#EBDCD3] bg-white">
            <div className="h-52 animate-pulse bg-[#FFF0E8]" />
            <div className="space-y-3 p-5">
              <div className="h-5 w-3/4 animate-pulse rounded-lg bg-[#F3E5DC]" />
              <div className="h-4 w-1/2 animate-pulse rounded-lg bg-[#F8EDE6]" />
              <div className="h-14 animate-pulse rounded-xl bg-[#FFF3EB]" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
