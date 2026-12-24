"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  PrintStudioExperience,
  type PrintStudioClientProps,
} from "@/components/print-studio/PrintStudioExperience";

function PrintStudioWithQueryParams(props: PrintStudioClientProps) {
  const searchParams = useSearchParams();
  const sample = searchParams.get("sample") ?? props.initialSample;
  const material = searchParams.get("material") ?? props.initialMaterialId;
  const color = searchParams.get("color") ?? props.initialColorId;

  return (
    <PrintStudioExperience
      forcedPrinterId={props.forcedPrinterId}
      initialSample={sample ?? undefined}
      initialMaterialId={material ?? undefined}
      initialColorId={color ?? undefined}
    />
  );
}

export function PrintStudioClient(props: PrintStudioClientProps) {
  return (
    <Suspense fallback={<PrintStudioExperience {...props} />}>
      <PrintStudioWithQueryParams {...props} />
    </Suspense>
  );
}

export type { PrintStudioClientProps };
