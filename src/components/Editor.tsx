import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { sql, SQLite } from '@codemirror/lang-sql';
import { bracketMatching, HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers, placeholder } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { useEffect, useRef } from 'react';
import type { Model } from '../../engine/types.ts';

const look = syntaxHighlighting(HighlightStyle.define([{ tag: t.keyword, color: 'var(--c1)', fontWeight: '650' }, { tag: [t.string, t.special(t.string)], color: 'var(--sql-text)' }, { tag: t.number, color: 'var(--sql-number)' }, { tag: t.comment, color: 'var(--soft)', fontStyle: 'italic' }, { tag: [t.standard(t.name), t.function(t.variableName)], color: 'var(--note)' }]));
const frame = EditorView.theme({ '&': { fontSize: '14.5px', backgroundColor: 'transparent', color: 'var(--ink)' }, '.cm-content': { fontFamily: "'Overpass Mono Variable', ui-monospace, monospace", padding: '14px 0', lineHeight: '1.62', caretColor: 'var(--note)' }, '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--soft)', border: 'none', fontFamily: "'Overpass Mono Variable', monospace", paddingLeft: '6px' }, '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--water) 32%, transparent)' }, '.cm-activeLineGutter': { backgroundColor: 'transparent' }, '&.cm-focused': { outline: 'none' }, '.cm-cursor': { borderLeftColor: 'var(--note)', borderLeftWidth: '2px' }, '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--c1) 24%, transparent) !important' }, '.cm-tooltip': { backgroundColor: 'var(--panel)', color: 'var(--ink)', border: '1px solid var(--hair-strong)', borderRadius: '8px', overflow: 'hidden' }, '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--c1)', color: 'var(--panel)' }, '.cm-placeholder': { color: 'var(--soft)' }, '.cm-scroller': { overflow: 'auto' } });
export function Editor({ value, model, label, onChange, onRun }: { value: string; model: Model; label: string; onChange(v: string): void; onRun(): void }) {
  const box = useRef<HTMLDivElement>(null), view = useRef<EditorView>(null), acts = useRef({ onChange, onRun }); acts.current = { onChange, onRun };
  useEffect(() => {
    const v = new EditorView({ parent: box.current!, state: EditorState.create({ doc: value, extensions: [keymap.of([{ key: 'Mod-Enter', run: () => { acts.current.onRun(); return true; }, preventDefault: true }]), lineNumbers(), history(), drawSelection(), highlightActiveLine(), bracketMatching(), closeBrackets(), autocompletion({ icons: false }), sql({ dialect: SQLite, upperCaseKeywords: true, schema: Object.fromEntries(model.tables.map((x) => [x.name, x.columns.map((c) => c.name)])) }), look, frame, EditorView.lineWrapping, placeholder('Write SELECT to begin, or ask the companion to write it'), EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false', tabindex: '0' }), keymap.of([...closeBracketsKeymap, ...completionKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]), EditorView.updateListener.of((u) => { if (u.docChanged) acts.current.onChange(u.state.doc.toString()); })] }) });
    view.current = v; return () => v.destroy();
  }, [model, label]);
  useEffect(() => { const v = view.current; if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } }); }, [value]);
  return <div className="editor" ref={box} />;
}
