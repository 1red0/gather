import { apiResponse } from "./api";
import { fileNameOf, handOver, inIphoneApp } from "./installed";

const SAVED_EVENT = "gather:file-saved";

/** A file that was just given to the person. */
export interface SavedFile {
  file: File;
  /** Whether the browser downloaded it, and not the share sheet, which says so itself. */
  isDownload: boolean;
  /** Words in it that print as empty boxes. */
  unreadable: string[];
}

export function onFileSaved(listener: (saved: SavedFile) => void): () => void {
  const onSaved = (event: Event) => listener((event as CustomEvent<SavedFile>).detail);
  window.addEventListener(SAVED_EVENT, onSaved);
  return () => window.removeEventListener(SAVED_EVENT, onSaved);
}

/** Saves a file through the browser's download, or the share sheet in the iPhone's Home Screen app. */
export async function saveFile(file: File, unreadable: string[] = []): Promise<void> {
  const isDownload = !inIphoneApp();
  if (isDownload) download(file);
  else await handOver(file);
  window.dispatchEvent(new CustomEvent<SavedFile>(SAVED_EVENT, { detail: { file, isDownload, unreadable } }));
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the file.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Saves a file the API makes, under the name it gives it. */
export async function downloadFromApi(path: string): Promise<void> {
  const response = await apiResponse(path);
  const name = fileNameOf(response.headers.get("content-disposition")) ?? "gather";
  const blob = await response.blob();
  await saveFile(new File([blob], name, { type: blob.type }));
}
