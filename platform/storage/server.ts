import "server-only";
import { supabase, SupabaseError } from "@/lib/supabase";

// Supabase Storage for private files of a site (today the songs of a music site, bucket «audio»). Every path starts with the site's folder,
// checked here, so a module cannot reach another site's files. Uploads go straight from the browser with a signed URL: a Vercel function takes
// no body over 4.5 MB.

export type PrivateBucket = "audio";

const objectPath = (siteId: string, path: string) => {
  if (!/^[a-z0-9-]+$/.test(siteId) || !path.startsWith(`${siteId}/`) || path.includes("..")) throw new Error(`storage: «${path}» no es de la carpeta de ${siteId}.`);
  return path.split("/").map(encodeURIComponent).join("/");
};

/**
 * A URL the browser can upload one file to, once, without the secret key. The browser sends the file with PUT to it, with the file's type.
 * Answers an absolute URL; the path must not exist yet (no overwrite).
 */
export async function signedUploadUrl(bucket: PrivateBucket, siteId: string, path: string): Promise<string> {
  const response = await supabase(`/storage/v1/object/upload/sign/${bucket}/${objectPath(siteId, path)}`, { method: "POST", headers: { "x-upsert": "false" } });
  if (response.status === 404) throw new SupabaseError(`Falta el bucket ${bucket} en Supabase. Corré supabase/schema.sql.`);
  const { url } = await response.json() as { url?: string };
  if (!url) throw new SupabaseError("Supabase no devolvió la dirección de subida.");
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1${url}`;
}

/**
 * An address that serves one private file for `seconds`, with ranges (the audio can be skipped through). Supabase serves it, not Vercel. Anyone
 * holding the address can read the file until it expires, so it is handed out one file at a time, short-lived.
 */
export async function signedDownloadUrl(bucket: PrivateBucket, siteId: string, path: string, seconds: number): Promise<string> {
  const response = await supabase(`/storage/v1/object/sign/${bucket}/${objectPath(siteId, path)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: Math.max(60, Math.round(seconds)) }),
  });
  if (response.status === 404) throw new SupabaseError(`No está el archivo en el bucket ${bucket}.`);
  const { signedURL } = await response.json() as { signedURL?: string };
  if (!signedURL) throw new SupabaseError("Supabase no devolvió la dirección del archivo.");
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1${signedURL}`;
}

/** Whether the file is in the bucket: a save checks it before it keeps a path the browser said it uploaded. */
export async function storedFile(bucket: PrivateBucket, siteId: string, path: string): Promise<boolean> {
  objectPath(siteId, path);
  const slash = path.lastIndexOf("/");
  const response = await supabase(`/storage/v1/object/list/${bucket}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prefix: path.slice(0, slash), search: path.slice(slash + 1), limit: 1 }),
  });
  if (response.status === 404) return false;
  const files = await response.json() as { name?: string }[];
  return files.some(file => file.name === path.slice(slash + 1));
}

/** Deletes files of the site. A file already gone is not an error. */
export async function removeFiles(bucket: PrivateBucket, siteId: string, paths: string[]): Promise<void> {
  if (!paths.length) return;
  for (const path of paths) objectPath(siteId, path);
  await supabase(`/storage/v1/object/${bucket}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths }) });
}
