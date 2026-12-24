import crypto from "crypto";
import { NextResponse } from "next/server";
import { createSketchEnquiry } from "@/lib/db";
import {
  detectSafeFileType,
  generateReferenceCode,
  savePrivateFile,
  StoredFileMeta,
} from "@/lib/storage";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();

    const name = String(formData.get("name") || "").trim();
    const replyMethodRaw = String(formData.get("replyMethod") || "email").trim();
    const contactValue = String(formData.get("contactValue") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const approximateDimensions = String(
      formData.get("approximateDimensions") || ""
    ).trim();
    const quantityRaw = Number(formData.get("quantity") || 1);
    const deadline = String(formData.get("deadline") || "").trim();
    const materialHint = String(formData.get("materialHint") || "").trim();

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your name so we know who to reply to." },
        { status: 400 }
      );
    }
    if (!contactValue || contactValue.length < 5) {
      return NextResponse.json(
        { error: "Please provide an email address or phone number for our reply." },
        { status: 400 }
      );
    }
    if (!description || description.length < 10) {
      return NextResponse.json(
        {
          error:
            "Please share a short description of the part or idea (at least 10 characters).",
        },
        { status: 400 }
      );
    }

    const replyMethod: "email" | "phone" | "whatsapp" =
      replyMethodRaw === "phone" || replyMethodRaw === "whatsapp"
        ? replyMethodRaw
        : "email";
    const quantity =
      Number.isFinite(quantityRaw) && quantityRaw >= 1 && quantityRaw <= 10000
        ? Math.floor(quantityRaw)
        : 1;

    let storedFile: StoredFileMeta | null = null;
    const maybeFile = formData.get("referenceFile");
    if (maybeFile && maybeFile instanceof File && maybeFile.size > 0) {
      const arrayBuf = await maybeFile.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const checked = detectSafeFileType(buffer, "sketch");
      if (!checked.valid) {
        return NextResponse.json(
          { error: checked.reason || "Unsupported reference file." },
          { status: 400 }
        );
      }
      storedFile = await savePrivateFile({
        buffer,
        originalName: maybeFile.name,
        bucket: "enquiries",
        mimeType: checked.mimeType,
        extension: checked.extension,
      });
    }

    const now = new Date().toISOString();
    const record = await createSketchEnquiry({
      id: crypto.randomUUID(),
      referenceCode: generateReferenceCode("ENQ"),
      name,
      replyMethod,
      contactValue,
      description,
      approximateDimensions,
      quantity,
      deadline,
      materialHint,
      file: storedFile,
      status: "new",
      staffNotes: "",
      adjustedPricePaise: null,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json(
      {
        referenceCode: record.referenceCode,
        createdAt: record.createdAt,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "We could not save your enquiry right now. Your form details are preserved—please retry or email us directly.",
      },
      { status: 500 }
    );
  }
}
