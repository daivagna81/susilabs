import type { Metadata } from "next";
import { AdminInboxClient } from "@/components/AdminInboxClient";
import { getAuthenticatedAdmin } from "@/lib/adminAuth";

export const metadata: Metadata = {
  title: "Studio Admin",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPage() {
  const admin = await getAuthenticatedAdmin();
  return <AdminInboxClient initialAuthenticated={Boolean(admin)} />;
}
