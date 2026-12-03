// Hash routes, so the static build works on any host without server rewrites.
//   #/                          landing page (all languages)
//   #/python                    the Python course (levels and lessons)
//   #/python/learn/<id>         one lesson
//   #/python/play?code=...      playground (also ?ex=<example id>)
//   #/go                        a planned language: a short "coming soon" page
// Old links (#/learn/<id>, #/play, #code=...) still work: they are rewritten to the Python routes.
import { useEffect, useState } from "react";
import { type LangId, findLanguage } from "./languages";

export type Route =
  | { page: "landing" }
  | { page: "lang"; lang: LangId }
  | { page: "planned"; lang: LangId }
  | { page: "lesson"; lang: LangId; id: string }
  | { page: "play"; lang: LangId; params: URLSearchParams };

export function parseRoute(hash: string): { route: Route; legacy: boolean } {
  const h = hash.replace(/^#/, "");
  if (h.startsWith("code=")) return { route: { page: "play", lang: "python", params: new URLSearchParams(h) }, legacy: true };
  const [path, query = ""] = h.split("?", 2);
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "learn" && parts[1]) return { route: { page: "lesson", lang: "python", id: decodeURIComponent(parts[1]) }, legacy: true };
  if (parts[0] === "play") return { route: { page: "play", lang: "python", params: new URLSearchParams(query) }, legacy: true };
  const lang = parts[0] ? findLanguage(parts[0]) : undefined;
  if (!lang) return { route: { page: "landing" }, legacy: false };
  if (lang.status === "planned") return { route: { page: "planned", lang: lang.id }, legacy: false };
  if (parts[1] === "learn" && parts[2]) return { route: { page: "lesson", lang: lang.id, id: decodeURIComponent(parts[2]) }, legacy: false };
  if (parts[1] === "play") return { route: { page: "play", lang: lang.id, params: new URLSearchParams(query) }, legacy: false };
  return { route: { page: "lang", lang: lang.id }, legacy: false };
}

function canonical(route: Route): string {
  if (route.page === "lesson") return href.lesson(route.id, route.lang);
  if (route.page === "play") return href.play(route.params.toString(), route.lang);
  if (route.page === "landing") return href.home;
  return href.lang(route.lang);
}

function current(): Route {
  const { route, legacy } = parseRoute(window.location.hash);
  if (legacy) window.history.replaceState(null, "", canonical(route));
  return route;
}

export function useRoute(): Route {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    const onHash = () => setRoute(current());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export const href = {
  home: "#/",
  lang: (lang: LangId = "python") => `#/${lang}`,
  lesson: (id: string, lang: LangId = "python") => `#/${lang}/learn/${encodeURIComponent(id)}`,
  play: (query = "", lang: LangId = "python") => `#/${lang}/play${query ? `?${query}` : ""}`,
};
