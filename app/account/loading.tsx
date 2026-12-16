export default function AccountLoading() {
  return (
    <main className="container-page min-h-[70vh] py-12">
      <div className="h-9 w-64 animate-pulse rounded-xl bg-[#F3E5DC]" />
      <div className="mt-6 flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 w-24 animate-pulse rounded-xl bg-[#FFF0E8]" />
        ))}
      </div>
      <div className="mt-7 space-y-4">
        {[0, 1].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-[24px] border border-[#EBDCD3] bg-white" />
        ))}
      </div>
    </main>
  );
}
