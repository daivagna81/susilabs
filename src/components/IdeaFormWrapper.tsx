"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ContactForm } from "@/components/ContactForm";

function IdeaFormInner() {
  const searchParams = useSearchParams();
  const material = searchParams.get("material");
  const service = searchParams.get("service");

  const prefill = material
    ? material
    : service === "laser-cutting"
      ? "Laser Cutting"
      : service === "cnc-milling"
        ? "CNC Milling"
        : "";

  return <ContactForm initialMaterialHint={prefill} />;
}

export function IdeaFormWrapper() {
  return (
    <Suspense fallback={<ContactForm initialMaterialHint="" />}>
      <IdeaFormInner />
    </Suspense>
  );
}
