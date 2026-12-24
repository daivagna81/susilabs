import { NextResponse } from "next/server";
import { MATERIALS, MaterialSwatch } from "@/config/materials";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";
import { getActiveMaterialColors, saveActiveMaterialColors } from "@/lib/db";

const ALLOWED_FINISHES = new Set<MaterialSwatch["finish"]>([
  "matte",
  "satin",
  "semi-gloss",
]);

function slugifyId(name: string, fallbackIdx: number): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return base || `color-${fallbackIdx + 1}`;
}

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const colors = await getActiveMaterialColors();
  return NextResponse.json(colors, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const incoming = (await request.json()) as Record<string, unknown>;
    const current = await getActiveMaterialColors();
    const next: Record<string, MaterialSwatch[]> = {};

    for (const mat of MATERIALS) {
      const rawList = incoming[mat.id];
      if (!Array.isArray(rawList)) {
        next[mat.id] = current[mat.id] ?? mat.swatches;
        continue;
      }

      const seenIds = new Set<string>();
      const cleaned: MaterialSwatch[] = [];

      for (let i = 0; i < Math.min(rawList.length, 40); i++) {
        const item = rawList[i] as Partial<MaterialSwatch> | null;
        if (!item || typeof item !== "object") continue;

        const name = String(item.name ?? "").trim().slice(0, 48);
        if (!name) continue;

        const rawHex = String(item.hex ?? "").trim();
        const hex = /^#[0-9a-fA-F]{6}$/.test(rawHex)
          ? rawHex.toUpperCase()
          : "#888888";

        const finish: MaterialSwatch["finish"] = ALLOWED_FINISHES.has(
          item.finish as MaterialSwatch["finish"]
        )
          ? (item.finish as MaterialSwatch["finish"])
          : "matte";

        let id = String(item.id ?? "").trim().slice(0, 48);
        if (!id || !/^[a-z0-9-]+$/i.test(id)) {
          id = slugifyId(name, i);
        }
        let uniqueId = id;
        let suffix = 2;
        while (seenIds.has(uniqueId)) {
          uniqueId = `${id}-${suffix++}`;
        }
        seenIds.add(uniqueId);

        cleaned.push({
          id: uniqueId,
          name,
          hex,
          finish,
          availableInStudio: Boolean(item.availableInStudio),
        });
      }

      next[mat.id] = cleaned;
    }

    const saved = await saveActiveMaterialColors(next);
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Could not save colour inventory." },
      { status: 400 }
    );
  }
}
