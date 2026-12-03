// CodeMirror 6 editor with three line highlights:
//   "ran"   = the line that just ran (light)
//   "next"  = the line that runs next (strong)
//   "error" = the line of an uncaught error
// A band over the "next" (or "error") line slides from line to line, so the eye can
// follow the program. The band is one element in the scroller, moved with a transition.
import { python } from "@codemirror/lang-python";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { useEffect, useRef } from "react";

export interface LineMarks {
  ran?: number;
  next?: number;
  error?: number;
}

// Syntax colors come from CSS tokens, so light and dark themes both stay readable.
const codeanimaHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword], color: "var(--syn-keyword)" },
  { tag: [t.function(t.definition(t.variableName)), t.definition(t.className)], color: "var(--syn-def)" },
  { tag: [t.string, t.special(t.string)], color: "var(--syn-string)" },
  { tag: [t.number, t.bool, t.null], color: "var(--syn-number)" },
  { tag: t.comment, color: "var(--syn-comment)", fontStyle: "italic" },
  { tag: [t.self, t.className], color: "var(--syn-self)" },
  { tag: t.operator, color: "var(--syn-operator)" },
]);

const setMarks = StateEffect.define<LineMarks>();

const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const effect of tr.effects) {
      if (!effect.is(setMarks)) continue;
      const doc = tr.state.doc;
      const marks: [number, string][] = [];
      const { ran, next, error } = effect.value;
      if (ran && ran !== next) marks.push([ran, "cm-line-ran"]);
      if (next) marks.push([next, "cm-line-next"]);
      if (error) marks.push([error, "cm-line-error"]);
      marks.sort((a, b) => a[0] - b[0]);
      const builder = new RangeSetBuilder<Decoration>();
      for (const [lineNo, cls] of marks) {
        if (lineNo < 1 || lineNo > doc.lines) continue;
        const line = doc.line(lineNo);
        builder.add(line.from, line.from, Decoration.line({ class: cls }));
      }
      deco = builder.finish();
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function CodePane({
  code,
  onChange,
  marks,
  readOnly = false,
}: {
  code: string;
  onChange: (code: string) => void;
  marks: LineMarks;
  readOnly?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const editable = useRef(new Compartment());
  const band = useRef<HTMLDivElement | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const editor = new EditorView({
      doc: code,
      parent: host.current!,
      extensions: [
        basicSetup,
        python(),
        syntaxHighlighting(codeanimaHighlight),
        marksField,
        editable.current.of(lockExtensions(readOnly)),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChangeRef.current(u.state.doc.toString());
        }),
        EditorView.contentAttributes.of({ "aria-label": "Python code" }),
      ],
    });
    view.current = editor;
    const b = document.createElement("div");
    b.className = "cm-band";
    b.setAttribute("aria-hidden", "true");
    editor.scrollDOM.appendChild(b);
    band.current = b;
    return () => editor.destroy();
    // The editor is created once; later code changes come in through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Replace the document when the code is changed from outside (examples, share link).
  useEffect(() => {
    const editor = view.current;
    if (editor && editor.state.doc.toString() !== code) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: code } });
    }
  }, [code]);

  useEffect(() => {
    view.current?.dispatch({ effects: editable.current.reconfigure(lockExtensions(readOnly)) });
  }, [readOnly]);

  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const effects: StateEffect<unknown>[] = [setMarks.of(marks)];
    const target = marks.next ?? marks.error;
    if (target && target <= editor.state.doc.lines) {
      effects.push(EditorView.scrollIntoView(editor.state.doc.line(target).from, { y: "nearest" }));
    }
    editor.dispatch({ effects });
    placeBand(editor, band.current, marks);
  }, [marks.ran, marks.next, marks.error]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className={`code-pane${readOnly ? " locked" : ""}`} ref={host} />;
}

function placeBand(editor: EditorView, band: HTMLDivElement | null, marks: LineMarks) {
  if (!band) return;
  const line = marks.error ?? marks.next;
  if (!line || line > editor.state.doc.lines) {
    band.classList.remove("on");
    return;
  }
  editor.requestMeasure({
    read: (v) => {
      const block = v.lineBlockAt(v.state.doc.line(line).from);
      const docTop = v.documentTop - v.scrollDOM.getBoundingClientRect().top + v.scrollDOM.scrollTop;
      return { top: docTop + block.top, height: block.height };
    },
    write: ({ top, height }) => {
      band.style.transform = `translateY(${top}px)`;
      band.style.height = `${height}px`;
      band.classList.toggle("error", line === marks.error);
      // The first time, put the band in place without a slide.
      if (!band.classList.contains("on")) {
        band.style.transition = "none";
        band.classList.add("on");
        void band.offsetHeight;
        band.style.transition = "";
      }
    },
  });
}

function lockExtensions(readOnly: boolean) {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}
