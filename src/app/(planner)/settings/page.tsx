import type { Metadata } from "next";

import { Settings } from "@/features/settings/ui/Settings";

export const metadata: Metadata = { title: "Settings | Gather" };

export default function SettingsPage() {
  return <Settings />;
}
