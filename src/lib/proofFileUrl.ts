import { supabase } from "@/integrations/supabase/client";

/**
 * Resolve a proof_images.file_url value (which may be either a legacy public
 * URL or a storage path) into a short-lived signed URL for the now-private
 * `proof-files` bucket.
 */
export async function getProofFileSignedUrl(
  fileUrlOrPath: string,
  expiresInSeconds = 60 * 60
): Promise<string | null> {
  if (!fileUrlOrPath) return null;

  let path = fileUrlOrPath;
  // If it looks like a full Supabase public URL, extract the storage path.
  const marker = "/storage/v1/object/public/proof-files/";
  const idx = fileUrlOrPath.indexOf(marker);
  if (idx >= 0) {
    path = fileUrlOrPath.substring(idx + marker.length);
  }

  const { data, error } = await supabase.storage
    .from("proof-files")
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data) {
    console.error("Failed to sign proof file URL", error);
    return null;
  }
  return data.signedUrl;
}

export async function signProofImages<T extends { file_url: string }>(
  images: T[]
): Promise<(T & { signed_url: string | null })[]> {
  return Promise.all(
    images.map(async (img) => ({
      ...img,
      signed_url: await getProofFileSignedUrl(img.file_url),
    }))
  );
}
