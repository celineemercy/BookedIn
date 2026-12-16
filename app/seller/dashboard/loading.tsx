export default function SellerDashboardLoading() {
  return (
    <main className="container-page min-h-[70vh] py-12">
      <div className="h-9 w-72 animate-pulse rounded-xl bg-[#F3E5DC]" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#FFF0E8]" />
        ))}
      </div>
      <div className="mt-7 h-56 animate-pulse rounded-[24px] border border-[#EBDCD3] bg-white" />
    </main>
  );
}
