import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Globe, Mail, Phone, User } from "lucide-react";
import { getWhatsAppHref, siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Reach Susi Labs directly by email, phone, or via susilabs.store. Led by Founder & CEO MOhit Suthar.",
  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  const whatsappHref = getWhatsAppHref(
    "Hi Susi Labs, I'd like to connect with the studio."
  );

  return (
    <div className="bg-[#101010] text-[#F6F3EC]">
      <section className="mx-auto max-w-[1380px] px-5 pb-14 pt-6 sm:px-8 sm:pt-8 lg:min-h-[calc(100dvh-64px)] lg:pb-20 lg:pt-8">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF641E]">
            Direct Studio Contact
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-5xl">
            Get in touch with Susi Labs.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#A8A298]">
            Reach our desk directly for enterprise prototyping, batch
            production, partnerships, or store enquiries.
          </p>
        </div>

        {/* Leadership + Direct Channels Grid */}
        <div className="mt-12 grid gap-6 lg:grid-cols-12">
          {/* Founder & CEO Spotlight Card */}
          <div className="flex flex-col justify-between border border-[#262626] border-t-[#FF641E] bg-[#141414] p-7 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-3 border-b border-[#242424] pb-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF641E]">
                  Leadership
                </span>
                <User className="h-4 w-4 text-[#767169]" />
              </div>

              <h2 className="mt-6 text-3xl font-semibold tracking-[-0.025em] text-[#F6F3EC]">
                {siteConfig.founder.name}
              </h2>
              <p className="mt-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[#A8A298]">
                {siteConfig.founder.role} · {siteConfig.name}
              </p>
              <p className="mt-5 text-sm leading-relaxed text-[#A8A298]">
                Overseeing custom hardware development, digital fabrication
                (3D printing, resin, laser cutting &amp; CNC milling), CAD &amp;
                DFM engineering, and client partnerships across India.
              </p>
            </div>

            <div className="mt-8 border-t border-[#242424] pt-4 font-mono text-[11px] text-[#767169]">
              {siteConfig.tagline}
            </div>
          </div>

          {/* Direct Contact Channels */}
          <div className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
            <a
              href={`mailto:${siteConfig.contact.email}`}
              className="group flex flex-col justify-between border border-[#262626] bg-[#141414] p-6 transition-colors hover:border-[#FF641E]"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
                  Email
                </span>
                <Mail className="h-4 w-4 text-[#FF641E]" />
              </div>
              <div className="mt-8">
                <p className="break-all font-mono text-base font-medium text-[#F6F3EC] group-hover:text-[#FF641E]">
                  {siteConfig.contact.email}
                </p>
                <p className="mt-1.5 text-xs text-[#767169]">
                  Quotes, CAD briefs &amp; partnerships
                </p>
              </div>
            </a>

            <a
              href={`tel:${siteConfig.contact.phoneHref}`}
              className="group flex flex-col justify-between border border-[#262626] bg-[#141414] p-6 transition-colors hover:border-[#FF641E]"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
                  Phone
                </span>
                <Phone className="h-4 w-4 text-[#FF641E]" />
              </div>
              <div className="mt-8">
                <p className="font-mono text-base font-medium text-[#F6F3EC] group-hover:text-[#FF641E]">
                  {siteConfig.contact.phoneDisplay}
                </p>
                <p className="mt-1.5 text-xs text-[#767169]">
                  Direct studio desk · India
                </p>
              </div>
            </a>

            <a
              href={siteConfig.contact.storeUrl}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col justify-between border border-[#262626] bg-[#141414] p-6 transition-colors hover:border-[#FF641E] sm:col-span-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
                  Our Online Store
                </span>
                <Globe className="h-4 w-4 text-[#FF641E]" />
              </div>
              <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-xl font-semibold text-[#F6F3EC] group-hover:text-[#FF641E]">
                    <span>{siteConfig.contact.storeDomain}</span>
                    <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </p>
                  <p className="mt-1.5 text-xs text-[#A8A298]">
                    Explore ready-to-order products and curated studio releases
                    on our sister storefront.
                  </p>
                </div>
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#FF641E]">
                  Visit store ↗
                </span>
              </div>
            </a>

            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-between border border-[#262626] bg-[#141414] px-6 py-4 transition-colors hover:border-[#FF641E] sm:col-span-2"
              >
                <span className="text-sm font-medium text-[#F6F3EC]">
                  Message Susi Labs on WhatsApp
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#FF641E]" />
              </a>
            )}
          </div>
        </div>

        {/* Clear separate paths into Studio or Idea Brief */}
        <div className="mt-12 grid gap-4 border-t border-[#222222] pt-10 sm:grid-cols-2">
          <Link
            href="/print"
            className="group flex items-center justify-between border border-[#262626] bg-[#141414] p-6 transition-colors hover:border-[#FF641E]"
          >
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
                Have a 3D file?
              </p>
              <p className="mt-1.5 text-lg font-semibold text-[#F6F3EC]">
                Open Print Studio
              </p>
            </div>
            <ArrowRight className="h-5 w-5 text-[#FF641E] transition-transform group-hover:translate-x-1" />
          </Link>

          <Link
            href="/idea"
            className="group flex items-center justify-between border border-[#262626] bg-[#141414] p-6 transition-colors hover:border-[#FF641E]"
          >
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
                No 3D file yet?
              </p>
              <p className="mt-1.5 text-lg font-semibold text-[#F6F3EC]">
                Start with an idea
              </p>
            </div>
            <ArrowRight className="h-5 w-5 text-[#FF641E] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>
    </div>
  );
}
