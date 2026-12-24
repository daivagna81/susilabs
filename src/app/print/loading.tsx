export default function PrintStudioLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex h-[calc(100dvh-4rem)] min-h-[580px] w-full flex-col items-center justify-center overflow-hidden bg-[#09090B] px-6 text-[#F6F3EC]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #F6F3EC 1px, transparent 1px), linear-gradient(to bottom, #F6F3EC 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />

      <div className="relative w-full max-w-xs space-y-5 text-center">
        <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#A8A298]">
          <span className="h-1.5 w-1.5 animate-pulse bg-[#FF641E]" />
          <span>Susi Labs · Print Studio</span>
        </div>

        <p className="text-lg font-medium tracking-[-0.02em] text-[#F6F3EC]">
          Preparing studio chamber…
        </p>

        <div className="h-[2px] w-full overflow-hidden bg-[#222226]">
          <div className="h-full w-2/5 animate-pulse bg-[#FF641E]" />
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#767169]">
          Loading 3D printer &amp; studio model
        </p>
      </div>
    </div>
  );
}
