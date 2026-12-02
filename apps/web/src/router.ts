// Hash routes, so the static build works on any host without server rewrites.
//   #/                 home (lesson list)
//   #/learn/<id>       one lesson
//   #/play?code=...    playground (old links "#code=..." still open the playground)
import { useEffect, useState } from "react";

export type Route =
  | { page: "home" }
  | { page: "lesson"; id: string }
  | { page: "play"; params: URLSearchParams };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, "");
  if (h.startsWith("code=")) return { page: "play", params: new URLSearchParams(h) };
  const [path, query = ""] = h.split("?", 2);
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "learn" && parts[1]) return { page: "lesson", id: decodeURIComponent(parts[1]) };
  if (parts[0] === "play") return { page: "play", params: new URLSearchParams(query) };
  return { page: "home" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export const href = {
  home: "#/",
  lesson: (id: string) => `#/learn/${encodeURIComponent(id)}`,
  play: (query = "") => `#/play${query ? `?${query}` : ""}`,
};
