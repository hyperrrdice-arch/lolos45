import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth/session";
import { getDb } from "@/server/db/db";
import AppShell from "@/components/AppShell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const profile = getDb().prepare("SELECT onboarded FROM study_profiles WHERE user_id=?").get(user.id) as { onboarded: number } | undefined;
  if (!profile || profile.onboarded !== 1) redirect("/onboarding");
  return <AppShell isAdmin={user.isAdmin}>{children}</AppShell>;
}
