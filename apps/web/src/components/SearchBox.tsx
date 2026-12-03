// A search box for the course. "/" puts the cursor in it. The arrow keys pick a result
// and Enter opens it.
import { useEffect, useRef, useState } from "react";
import { searchCourse } from "../lessons/search";

export function SearchBox({
  value,
  onChange,
  slash = true,
  autoFocus = false,
  placeholder = "Search lessons…",
  onOpen,
  className = "",
}: {
  value: string;
  onChange: (q: string) => void;
  /** Listen for "/" on the page. */
  slash?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  /** Called when the learner opens a result. */
  onOpen?: () => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pick, setPick] = useState(0);
  const hits = searchCourse(value);

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
  useEffect(() => setPick(0), [value]);
  useEffect(() => {
    if (!slash) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key !== "/" || target.closest(".cm-editor, input, textarea, select")) return;
      if (!input.current || input.current.offsetParent === null) return;
      e.preventDefault();
      input.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slash]);

  const open = (i: number) => {
    const hit = hits[i];
    if (!hit) return;
    window.location.hash = hit.href.slice(1);
    onChange("");
    input.current?.blur();
    onOpen?.();
  };

  return (
    <div className={`search ${className}`} role="search">
      <label className="search-field">
        <span className="search-icon" aria-hidden="true">⌕</span>
        <input
          ref={input}
          type="search"
          value={value}
          placeholder={placeholder}
          aria-label="Search the course"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setPick((p) => Math.min(hits.length - 1, p + 1));
            else if (e.key === "ArrowUp") setPick((p) => Math.max(0, p - 1));
            else if (e.key === "Enter") open(pick);
            else if (e.key === "Escape") {
              onChange("");
              input.current?.blur();
            } else return;
            e.preventDefault();
            e.stopPropagation();
          }}
        />
        {slash && !value && <kbd className="search-kbd">/</kbd>}
      </label>
      {value.trim() && (
        <ul className="search-hits" aria-label="Search results">
          {hits.length === 0 && <li className="search-none">No lesson matches “{value}”.</li>}
          {hits.map((h, i) => (
            <li key={`${h.kind}-${h.id}`}>
              <a
                className={`search-hit${i === pick ? " on" : ""}`}
                href={h.href}
                onMouseEnter={() => setPick(i)}
                onClick={() => {
                  onChange("");
                  onOpen?.();
                }}
              >
                <span className="search-kind" aria-hidden="true">{h.kind === "lesson" ? "◆" : "▶"}</span>
                <span className="search-text">
                  <strong>{h.title}</strong>
                  <span>{h.where}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
