import { useCallback, useState } from "react";
import { errorMessage } from "../services/client";
import { useToast } from "./useToast";

/**
 * Runs an async mutation with a busy flag and toast feedback.
 * Resolves to true on success so callers can close dialogs etc.
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn: () => Promise<unknown>, success?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, [toast]);
  return { run, busy };
}
