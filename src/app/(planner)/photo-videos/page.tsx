import type { Metadata } from "next";

import { ResourcePage } from "@/components/ResourcePage";

export const metadata: Metadata = { title: "Photo + video | Gather" };

export default function PhotoVideosPage() {
  return <ResourcePage resourceKey="photo-videos" />;
}
