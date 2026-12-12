import { useEffect, useState } from "react";
import { signedUrls } from "../services/photos";

/** Fetches short-lived signed URLs for private storage paths. */
export function useSignedUrls(paths: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const key = [...paths].sort().join("|");

  useEffect(() => {
    let active = true;
    if (!paths.length) { setUrls({}); return; }
    signedUrls(paths)
      .then(u => { if (active) { setUrls(u); setError(""); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "Could not load images."); });
    return () => { active = false; };
    // Depends on the joined path list (stable), not the array identity.
  }, [key]);

  return { urls, error };
}
