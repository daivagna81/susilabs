import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { IdeaFormWrapper } from "@/components/IdeaFormWrapper";

export const metadata: Metadata = {
  title: "Start with an idea",
  description:
    "No 3D file yet? Share your idea, reference image, or rough dimensions and Susi Labs will engineer and produce the part with you.",
  alternates: {
    canonical: "/idea",
  },
};

export default function StartWithIdeaPage() {
  return (
    <div className="mx-auto max-w-[1380px] px-5 pb-14 pt-4 sm:px-8 sm:pt-5 lg:min-h-[calc(100dvh-64px)] lg:pb-20 lg:pt-6">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FF641E]">
            Start with an idea
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-5xl">
            No 3D file?
            <br />
            No problem.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#A8A298]">
            Share a concept, reference photo, broken part, or rough
            measurements. Our team will review feasibility, help turn your idea
            into production-ready 3D CAD, and recommend the right material and
            process.
          </p>

          <div className="mt-8 space-y-3 border-t border-[#242424] pt-7 text-xs text-[#A8A298]">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#767169]">
              What happens next
            </p>
            <p>01 · Direct engineer review of your idea &amp; reference files</p>
            <p>02 · CAD design, material recommendation &amp; transparent INR quote</p>
            <p>03 · Studio production, finishing &amp; Pan-India dispatch</p>
          </div>

          <div className="mt-8 border border-[#242424] bg-[#141414] p-5 text-sm text-[#A8A298]">
            Already have an STL file?{" "}
            <Link
              href="/print"
              className="susi-underline inline-flex items-center gap-1 font-medium text-[#F6F3EC] transition-colors hover:text-[#FF641E]"
            >
              Open Print Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="border border-[#242424] bg-[#121212] p-5 sm:p-6">
            <IdeaFormWrapper />
          </div>
        </div>
      </div>
    </div>
  );
}
