import { NextResponse } from "next/server";
import { getMaterialsWithActiveColors } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const materials = await getMaterialsWithActiveColors();
  return NextResponse.json(
    { materials },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
