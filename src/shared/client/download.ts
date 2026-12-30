import { apiResponse } from "./api";
import { fileNameOf, handOver, inIphoneApp } from "./installed";

/** Saves a file through the browser's download, or the share sheet in the iPhone's Home Screen app. */
export async function saveFile(file: File): Promise<void> {
  if (inIphoneApp()) return handOver(file);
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
