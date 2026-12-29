declare module 'sql.js/dist/sql-wasm-browser.js' { import init from 'sql.js'; export default init; }
declare module 'sql.js/dist/sql-asm.js' { import init from 'sql.js'; export default init; }
declare module '*.css';
declare module '*?raw' { const text: string; export default text; }
