import type { Metadata } from "next";
import { getMaterialsWithActiveColors } from "@/lib/db";
import { MaterialsCatalogClient } from "@/components/MaterialsCatalogClient";

export const metadata: Metadata = {
  title: "Materials",
  description:
    "Explore available digital fabrication materials at Susi Labs—everyday uses, surface finish, limitations, and real colour swatches.",
  alternates: {
    canonical: "/materials",
  },
};

export default async function MaterialsPage() {
  const materials = await getMaterialsWithActiveColors();

  return (
    <div className="mx-auto max-w-[1380px] px-5 pb-14 pt-6 sm:px-8 sm:pt-8 lg:pb-20 lg:pt-8">
      <div className="max-w-2xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#767169]">
          Shared Studio Inventory
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#F6F3EC] sm:text-5xl">
          Materials
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[#A8A298]">
          We explain polymers by how they behave in your hands—surface finish,
          heat limits, and where they work best. Selecting a material carries
          directly into Print Studio.
        </p>
      </div>

      <MaterialsCatalogClient initialMaterials={materials} />
    </div>
  );
}
