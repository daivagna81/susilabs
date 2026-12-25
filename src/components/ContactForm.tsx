"use client";

import React, { useState } from "react";
import { Check, Paperclip, Upload, X } from "lucide-react";
import { getWhatsAppHref, siteConfig } from "@/config/site";

interface ContactFormProps {
  initialMaterialHint?: string;
}

export function ContactForm({ initialMaterialHint = "" }: ContactFormProps) {
  const [name, setName] = useState("");
  const [replyMethod, setReplyMethod] = useState<"email" | "phone" | "whatsapp">(
    "email"
  );
  const [contactValue, setContactValue] = useState("");
  const [description, setDescription] = useState("");
  const [approximateDimensions, setApproximateDimensions] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [deadline, setDeadline] = useState("");
  const [materialHint, setMaterialHint] = useState(initialMaterialHint);
  const [file, setFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);

  const whatsappEnabled = Boolean(getWhatsAppHref());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("replyMethod", replyMethod);
      formData.append("contactValue", contactValue);
      formData.append("description", description);
      formData.append("approximateDimensions", approximateDimensions);
      formData.append("quantity", quantity);
      formData.append("deadline", deadline);
      formData.append("materialHint", materialHint);
      if (file) {
        formData.append("referenceFile", file);
      }

      const res = await fetch("/api/enquiries", {
        method: "POST",
        body: formData,
      });
      const isJson = res.headers.get("content-type")?.includes("application/json");
      if (!isJson) {
        setErrorMessage(
          `Online form submission is inactive on this static preview. Email your brief directly to ${siteConfig.contact.email} or call ${siteConfig.contact.phoneDisplay}.`
        );
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        // Preserve all form fields on failure
        setErrorMessage(
          data.error ||
            "Could not submit your enquiry. Your details are still here—please try again."
        );
        return;
      }

      setReferenceCode(data.referenceCode);
    } catch {
      setErrorMessage(
        "Network error while sending your brief. Your form details are preserved—please retry or email us directly."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (referenceCode) {
    return (
      <div className="border border-[#2A2A2A] bg-[#151515] p-8">
        <div className="flex items-center gap-2.5 text-[#FF641E]">
          <Check className="h-5 w-5" />
          <span className="font-mono text-xs uppercase tracking-[0.16em]">
            Enquiry received
          </span>
        </div>
        <h2 className="mt-4 text-2xl font-semibold text-[#F6F3EC]">
          We have your brief.
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#A8A298]">
          Your reference is saved privately in our studio inbox. Keep this
          number handy if you want to follow up.
        </p>
        <div className="mt-6 border border-[#2A2A2A] bg-[#101010] px-4 py-3 font-mono text-base text-[#F6F3EC]">
          {referenceCode}
        </div>
        <button
          type="button"
          onClick={() => {
            setReferenceCode(null);
            setDescription("");
            setFile(null);
          }}
          className="mt-6 border border-[#323232] px-4 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#F6F3EC]"
        >
          Send another brief
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {errorMessage && (
        <div
          role="alert"
          className="border border-[#FF641E] bg-[#1B1410] px-4 py-2.5 text-sm text-[#F6F3EC]"
        >
          {errorMessage}
        </div>
      )}

      {/* Idea / Reference Image Upload */}
      <div>
        <label
          htmlFor="reference-file"
          className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
        >
          Reference image, drawing, or brief (optional)
        </label>
        <div className="mt-1.5 border border-dashed border-[#343434] bg-[#151515] px-4 py-3">
          {file ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5 text-sm text-[#F6F3EC]">
                <Paperclip className="h-4 w-4 shrink-0 text-[#FF641E]" />
                <span className="truncate">{file.name}</span>
                <span className="shrink-0 font-mono text-xs text-[#767169]">
                  {(file.size / (1024 * 1024)).toFixed(2)} MB
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFile(null)}
                className="inline-flex h-7 w-7 items-center justify-center border border-[#2E2E2E] text-[#A8A298] hover:text-[#F6F3EC]"
                aria-label="Remove reference file"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <label
              htmlFor="reference-file"
              className="flex cursor-pointer flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <Upload className="h-4 w-4 text-[#FF641E]" />
                <div>
                  <p className="text-sm text-[#F6F3EC]">
                    Attach a reference photo, drawing, or concept PDF
                  </p>
                  <p className="font-mono text-[11px] text-[#767169]">
                    PNG, JPG, WebP, or PDF · Up to 15 MB · Stored privately
                  </p>
                </div>
              </div>
              <span className="border border-[#343434] px-3 py-1.5 text-xs font-medium text-[#F6F3EC]">
                Choose file
              </span>
            </label>
          )}
          <input
            id="reference-file"
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="sr-only"
          />
        </div>
      </div>

      {/* Description */}
      <div>
        <label
          htmlFor="brief-description"
          className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
        >
          What are we making? *
        </label>
        <textarea
          id="brief-description"
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe what the part does, what it attaches to, or the finish you have in mind. No CAD jargon needed."
          className="mt-1.5 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 py-2.5 text-sm text-[#F6F3EC] placeholder:text-[#66615B] focus:border-[#FF641E] focus:outline-none"
        />
      </div>

      {/* Dimensions, Quantity, Deadline */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="brief-dims"
            className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
          >
            Approx. dimensions
          </label>
          <input
            id="brief-dims"
            type="text"
            value={approximateDimensions}
            onChange={(e) => setApproximateDimensions(e.target.value)}
            placeholder="e.g. 120 × 80 × 40 mm"
            className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 font-mono text-xs text-[#F6F3EC] placeholder:text-[#66615B] focus:border-[#FF641E] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="brief-qty"
            className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
          >
            Quantity
          </label>
          <input
            id="brief-qty"
            type="number"
            min={1}
            max={10000}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 font-mono text-xs text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="brief-deadline"
            className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
          >
            Target date (optional)
          </label>
          <input
            id="brief-deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 font-mono text-xs text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
          />
        </div>
      </div>

      {materialHint && (
        <div>
          <label
            htmlFor="brief-material"
            className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
          >
            Material preference
          </label>
          <input
            id="brief-material"
            type="text"
            value={materialHint}
            onChange={(e) => setMaterialHint(e.target.value)}
            className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 text-sm text-[#F6F3EC] focus:border-[#FF641E] focus:outline-none"
          />
        </div>
      )}

      {/* Name & Reply Method */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="brief-name"
            className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
          >
            Your name *
          </label>
          <input
            id="brief-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 text-sm text-[#F6F3EC] placeholder:text-[#66615B] focus:border-[#FF641E] focus:outline-none"
          />
        </div>

        <div>
          <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]">
            Preferred reply method
          </span>
          <div className="mt-1.5 flex gap-2">
            {(["email", "phone", ...(whatsappEnabled ? ["whatsapp"] : [])] as const).map(
              (method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setReplyMethod(method as "email" | "phone" | "whatsapp")}
                  className={`h-10 flex-1 border text-xs font-medium capitalize transition-colors ${
                    replyMethod === method
                      ? "border-[#FF641E] bg-[#FF641E] font-semibold text-[#101010]"
                      : "border-[#2E2E2E] bg-[#151515] text-[#A8A298] hover:text-[#F6F3EC]"
                  }`}
                >
                  {method}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      <div>
        <label
          htmlFor="brief-contact"
          className="block font-mono text-[11px] uppercase tracking-[0.14em] text-[#A8A298]"
        >
          {replyMethod === "email" ? "Email address *" : "Phone number *"}
        </label>
        <input
          id="brief-contact"
          type={replyMethod === "email" ? "email" : "tel"}
          required
          value={contactValue}
          onChange={(e) => setContactValue(e.target.value)}
          placeholder={
            replyMethod === "email" ? "you@domain.com" : "+91 98XXX XXXXX"
          }
          className="mt-1.5 h-10 w-full border border-[#2E2E2E] bg-[#151515] px-3.5 text-sm text-[#F6F3EC] placeholder:text-[#66615B] focus:border-[#FF641E] focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <p className="text-[11px] leading-relaxed text-[#767169]">
          {siteConfig.policies.filePrivacySummary}
        </p>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 shrink-0 items-center justify-center bg-[#FF641E] px-6 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#FF783B] disabled:opacity-60"
        >
          {submitting ? "Sending brief…" : "Send brief to Susi Labs"}
        </button>
      </div>
    </form>
  );
}
