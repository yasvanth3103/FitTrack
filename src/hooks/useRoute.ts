import { useCallback, useEffect, useState } from "react";

export type PageKey = "dashboard" | "workouts" | "nutrition" | "body" | "habits" | "profile" | "settings";
export const PAGE_KEYS: PageKey[] = ["dashboard", "workouts", "nutrition", "body", "habits", "profile", "settings"];

export type Route = { page: PageKey; id?: string };

/** Hash routing (#/workouts/<id>) — survives refreshes and needs no server config. */
export function parseHash(hash: string): Route {
  const [, page, id] = hash.replace(/^#/, "").split("/");
  return PAGE_KEYS.includes(page as PageKey) ? { page: page as PageKey, id: id || undefined } : { page: "dashboard" };
}

export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => { setRoute(parseHash(window.location.hash)); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const navigate = useCallback((page: PageKey, id?: string) => {
    window.location.hash = id ? `/${page}/${id}` : `/${page}`;
  }, []);
  return { route, navigate };
}
