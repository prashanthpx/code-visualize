// The languages that codeanima knows. A "planned" language shows grayed out on the landing
// page and in the course tree; it has no lessons and no runtime yet.
export type LangId = "python" | "go";

export interface Language {
  id: LangId;
  name: string;
  status: "ready" | "planned";
  /** Two letters for the language badge (not a logo). */
  mark: string;
  blurb: string;
}

export const LANGUAGES: Language[] = [
  {
    id: "python",
    name: "Python",
    status: "ready",
    mark: "py",
    blurb: "Names and objects, lists and dicts, functions and frames, generators, exceptions and classes.",
  },
  {
    id: "go",
    name: "Go",
    status: "planned",
    mark: "go",
    blurb: "Slices and arrays, pointers, structs and interfaces, goroutines and channels.",
  },
];

export function findLanguage(id: string): Language | undefined {
  return LANGUAGES.find((l) => l.id === id);
}
