import { CLIENTS_AND_PARTNERS } from "@/config/clients";

interface ClientsSectionProps {
  /** Render as a standalone page header (h1) or embedded homepage section (h2) */
  asPage?: boolean;
}

export function ClientsSection({ asPage = false }: ClientsSectionProps) {
  return (
    <section
      id="clients"
      aria-labelledby="clients-partners-heading"
      className={
        asPage
          ? "scroll-mt-20 bg-[#101010] text-[#F6F3EC]"
          : "scroll-mt-20 border-t border-[#222222] bg-[#101010] text-[#F6F3EC]"
      }
    >
      <div
        className={`mx-auto max-w-[1380px] px-5 sm:px-8 ${
          asPage ? "py-14 lg:py-20" : "py-20 lg:py-28"
        }`}
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#222222] pb-8 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF641E]">
              Trusted by builders
            </p>
            {asPage ? (
              <h1
                id="clients-partners-heading"
                className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-5xl"
              >
                CLIENTS &amp; PARTNERS.
              </h1>
            ) : (
              <h2
                id="clients-partners-heading"
                className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-4xl"
              >
                CLIENTS &amp; PARTNERS.
              </h2>
            )}
          </div>
          <p className="text-sm text-[#A8A298] md:text-right">
            Teams building real hardware with SUSI Labs.
          </p>
        </div>

        <div className="mt-10 grid gap-8 md:grid-cols-2">
          {CLIENTS_AND_PARTNERS.map((client, idx) => (
            <article
              key={client.id}
              className={`flex flex-col justify-between border border-[#222222] bg-[#141414] p-6 sm:p-8 ${
                idx === 1 ? "border-t-[#FF641E]/55" : ""
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222222] pb-4">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#FF641E]">
                    {client.category}
                  </span>
                  <span className="border border-[#2C313A] bg-[#161920] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#D7DCE5]">
                    {client.status}
                  </span>
                </div>

                <h3 className="mt-6 text-2xl font-semibold tracking-[-0.02em] text-[#F6F3EC]">
                  {client.name}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#A8A298]">
                  {client.description}
                </p>
              </div>

              <blockquote className="mt-7 border-l-2 border-[#22C55E] bg-[#101216] px-4 py-3.5 text-sm italic leading-relaxed text-[#E5E2DB]">
                &ldquo;{client.quote}&rdquo;
              </blockquote>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
