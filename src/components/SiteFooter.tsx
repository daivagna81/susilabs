import Link from "next/link";
import { getWhatsAppHref, siteConfig } from "@/config/site";
import { SusiLabsLogo } from "@/components/SusiLabsLogo";

export function SiteFooter() {
  const whatsappHref = getWhatsAppHref("Hi Susi Labs, I have a fabrication enquiry.");

  return (
    <footer className="border-t border-[#242424] bg-[#101010] text-[#A8A298]">
      <div className="mx-auto grid max-w-[1380px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-12">
        <div className="md:col-span-5">
          <div className="text-[#F6F3EC]">
            <SusiLabsLogo className="h-[20px] w-auto" />
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#A8A298]">
            Independent digital fabrication studio in India. 3D printing, resin,
            laser cutting, and CNC milling—from uploaded files or custom ideas.
          </p>
          <p className="mt-4 max-w-sm text-xs leading-relaxed text-[#767169]">
            {siteConfig.policies.filePrivacySummary}
          </p>
        </div>

        <div className="md:col-span-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#767169]">
            Studio
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/" className="hover:text-[#F6F3EC]">
                Home
              </Link>
            </li>
            <li>
              <Link href="/print" className="text-[#F6F3EC] hover:text-[#FF641E]">
                Print Studio
              </Link>
            </li>
            <li>
              <Link href="/#clients" className="hover:text-[#F6F3EC]">
                Clients
              </Link>
            </li>
            <li>
              <Link href="/materials" className="hover:text-[#F6F3EC]">
                Materials
              </Link>
            </li>
            <li>
              <Link href="/idea" className="hover:text-[#F6F3EC]">
                Start with an idea
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-[#F6F3EC]">
                Contact
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#767169]">
            Direct contact
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <a
                href={`mailto:${siteConfig.contact.email}`}
                className="susi-underline inline-block font-mono text-[13px] text-[#F6F3EC] transition-colors hover:text-[#FF641E]"
              >
                {siteConfig.contact.email}
              </a>
            </li>
            <li>
              <a
                href={`tel:${siteConfig.contact.phoneHref}`}
                className="susi-underline inline-block font-mono text-[13px] text-[#F6F3EC] transition-colors hover:text-[#FF641E]"
              >
                {siteConfig.contact.phoneDisplay}
              </a>
            </li>
            <li>
              <a
                href={siteConfig.contact.storeUrl}
                target="_blank"
                rel="noreferrer"
                className="susi-underline inline-block font-mono text-[13px] text-[#F6F3EC] transition-colors hover:text-[#FF641E]"
              >
                {siteConfig.contact.storeDomain} ↗
              </a>
            </li>
            {whatsappHref && (
              <li>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="susi-underline inline-block text-sm text-[#F6F3EC] transition-colors hover:text-[#FF641E]"
                >
                  WhatsApp studio desk
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-[#1D1D1D]">
        <div className="mx-auto flex max-w-[1380px] flex-col justify-between gap-2 px-5 py-5 text-xs text-[#767169] sm:flex-row sm:px-8">
          <p>
            © {new Date().getFullYear()} {siteConfig.name} ·{" "}
            <span className="font-mono">{siteConfig.canonicalDomain.replace(/^https?:\/\//, "")}</span>
          </p>
          <p>
            No account required · Quotes reviewed before production
          </p>
        </div>
      </div>
    </footer>
  );
}
