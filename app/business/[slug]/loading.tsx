export default function BusinessLoading() {
  return (
    <main className="container-page min-h-[70vh] py-8">
      <div className="h-5 w-36 animate-pulse rounded-lg bg-[#F3E5DC]" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_.8fr]">
        <div className="space-y-4">
          <div className="h-6 w-40 animate-pulse rounded-full bg-[#FFF0E8]" />
          <div className="h-12 w-3/4 animate-pulse rounded-xl bg-[#F3E5DC]" />
          <div className="h-20 w-full animate-pulse rounded-xl bg-[#F8EDE6]" />
        </div>
        <div className="h-64 animate-pulse rounded-[26px] bg-[#FFF0E8] lg:min-h-[380px]" />
      </div>
    </main>
  );
}
