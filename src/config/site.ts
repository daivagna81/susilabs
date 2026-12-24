export const siteConfig = {
  name: "Susi Labs",
  wordmark: "SUSI LABS",
  tagline: "Independent Digital Fabrication Studio — India",
  canonicalDomain:
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://susilabs.in",
  logoPath: null as string | null, // Set to "/logo.svg" when the official Susi Labs logo asset is supplied
  founder: {
    name: "MOhit Suthar",
    role: "Founder & CEO",
  },
  contact: {
    email: "susilabs.global@gmail.com",
    phoneDisplay: "+91 74139 40329",
    phoneHref: "+917413940329",
    storeDomain: "susilabs.store",
    storeUrl: "https://susilabs.store",
    whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || "",
    location: "India",
  },
  policies: {
    fileRetentionDays: Number(process.env.FILE_RETENTION_DAYS || 30),
    filePrivacySummary:
      "Uploaded models and idea briefs are stored privately for quoting and review only. Files are never indexed, shared publicly, or used for training, and are deleted automatically after the retention period or sooner on request.",
    shippingPolicyText: "Shipping and applicable taxes are confirmed during studio review before payment.",
    deliveryNote:
      "Estimated time reflects machine printing duration only. Queue, post-processing, inspection, and shipping time are confirmed when we review your request.",
  },
} as const;

export function getWhatsAppHref(prefill?: string): string | null {
  const num = siteConfig.contact.whatsappNumber.replace(/[^\d]/g, "");
  if (!num) return null;
  const query = prefill ? `?text=${encodeURIComponent(prefill)}` : "";
  return `https://wa.me/${num}${query}`;
}
