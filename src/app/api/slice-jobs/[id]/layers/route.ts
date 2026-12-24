import { NextResponse } from "next/server";
import { getSliceJob } from "@/lib/db";
import { readPrivateFile } from "@/lib/storage";
import { getVisitorSessionId } from "@/lib/visitorSession";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const sessionId = await getVisitorSessionId();
  if (!sessionId) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const job = await getSliceJob(id);
  if (!job || job.visitorSessionId !== sessionId) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  if (!job.layerPreviewPath) {
    return NextResponse.json(
      { error: "Layer preview is not available for this job." },
      { status: 404 }
    );
  }

  const raw = await readPrivateFile(job.layerPreviewPath);
  if (!raw) {
    return NextResponse.json(
      { error: "Layer preview file could not be read." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(raw), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
