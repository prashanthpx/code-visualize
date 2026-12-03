// Search the course: lesson titles, summaries and hooks, and the playground examples.
import { EXAMPLES } from "../examples";
import { href } from "../router";
import { LESSONS, LEVELS } from "./index";

export interface Hit {
  kind: "lesson" | "example";
  id: string;
  title: string;
  /** Where it is: "Level 2 · Data structures" or "Playground". */
  where: string;
  href: string;
}

const plain = (s: string) => s.toLowerCase().replace(/[`*]/g, "");

export function searchCourse(query: string, limit = 8): Hit[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { hit: Hit; score: number }[] = [];
  for (const l of LESSONS) {
    const title = plain(l.title);
    const rest = plain(`${l.summary} ${l.hook} ${l.code}`);
    if (!words.every((w) => title.includes(w) || rest.includes(w))) continue;
    const level = LEVELS.find((v) => v.level === l.level);
    const score = words.filter((w) => title.includes(w)).length * 2 + 1;
    scored.push({
      score,
      hit: { kind: "lesson", id: l.id, title: l.title, where: `Level ${l.level} · ${level?.title ?? ""}`, href: href.lesson(l.id) },
    });
  }
  for (const e of EXAMPLES) {
    const title = plain(e.title);
    const rest = plain(e.code);
    if (!words.every((w) => title.includes(w) || rest.includes(w))) continue;
    scored.push({
      score: words.filter((w) => title.includes(w)).length * 2,
      hit: { kind: "example", id: e.id, title: e.title, where: "Playground", href: href.play(`ex=${e.id}`) },
    });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.hit);
}
