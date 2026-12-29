import { useEffect, useRef, useState } from 'react';
import { HELP } from '../../engine/help.ts';
import { PAGES } from '../components/Frame.tsx';
import { FREE_PLAN, type Health } from '../lib/api.ts';
import { OWNER } from '../lib/owner.ts';

export function Info({ topic, onPage, health }: { topic: string; onPage(p: string): void; health: Health }) {
  const [id, name] = PAGES.find((p) => p[0] === topic) ?? PAGES[0], head = useRef<HTMLHeadingElement>(null); useEffect(() => { head.current?.focus({ preventScroll: true }); }, [id]);
  return <div className="info"><nav aria-label="Help pages">{PAGES.map((p) => <button type="button" key={p[0]} aria-current={p[0] === id ? 'page' : undefined} onClick={() => onPage(p[0])}>{p[1]}</button>)}</nav>
    <article><h1 ref={head} tabIndex={-1}>{name}</h1>{id === 'faq' ? <div className="faq">{HELP.map((h) => <details key={h.question}><summary>{h.question}</summary><p>{h.answer}</p></details>)}</div> : id === 'accuracy' ? <Accuracy /> : id === 'privacy' ? <Privacy health={health} /> : id === 'terms' ? <Terms /> : <Notices />}</article></div>;
}
const Mail = () => <a href={`mailto:${OWNER.email}?subject=COMPASS`}>{OWNER.email}</a>;
const Accuracy = () => <>
  <p>COMPASS is a helper, not a replacement for your judgment. This page says what was tested and what was not.</p>
  <h2>What was tested</h2><ul><li>The SQL that COMPASS writes was compared with totals counted row by row, without SQL. They matched for 6 measures, for 4 regions and the whole company, over 3 periods.</li><li>Every measure was run with every grouping it allows, more than 250 combinations. For measures that add up, the parts matched the total.</li><li>Every question the companion offers was answered in every step, for all three sample requests.</li></ul>
  <h2>What was not tested</h2><ul><li>The Power BI formulas follow the same rules as the SQL, but they were not run in Power BI.</li><li>SQL copied for Snowflake, Databricks, Oracle, PostgreSQL and SQL Server is rewritten by rules. It was not run on those databases.</li><li>Requests are read with word rules, tested on the samples and on dates. Unusual wording can be misread, so the brief lists what it assumed.</li></ul>
  <h2>Known limits</h2><ul><li>Findings describe what moved together. They do not prove a cause.</li><li>With your own files, COMPASS guesses the links and measures from column names. Check them in the Data step.</li><li>The practice score uses simple rules. It cannot judge tone or how you come across.</li><li>COMPASS does not connect to live databases yet.</li></ul></>;
const Privacy = ({ health }: { health: Health }) => <>
  <p>Last updated {OWNER.updated}. This page is a plain description, not legal advice.</p>
  <h2>What stays in your browser</h2><p>Your files, requests, queries, results and reports are kept in this browser on this device. Deleting a piece of work on the home page removes it. Clearing your browser data removes everything.</p>
  <h2>What is sent when AI is on</h2><p>{health.ai ? `AI is on here, using ${health.model}.` : 'AI is off here, so nothing is sent.'} The companion answers most questions by itself. When it cannot, your question is sent with your brief, the names of your tables and columns, the values of short lists such as regions, your SQL, and up to 24 rows of each result you have run. Columns that look personal, such as names and emails, are left out of those results. {health.ai && health.free ? FREE_PLAN : ''}</p>
  <h2>Speech</h2><p>When you speak an answer or use meeting help, your browser turns speech into text. Some browsers, such as Chrome, send the sound to their maker for this. COMPASS does not receive, record or keep the sound. Text from a live meeting is not saved.</p>
  <h2>The website</h2><p>The site uses no advertising and no tracking cookies. The company that hosts it, Vercel, handles technical details of each visit, such as your IP address. The site uses that address for a short time to limit how many AI questions one visitor can ask.</p>
  <h2>Contact</h2><p>Write to <Mail />.</p></>;
const Terms = () => <>
  <p>Last updated {OWNER.updated}. These are plain terms and were not written by a lawyer.</p>
  <h2>Using COMPASS</h2><p>You may use this site to try COMPASS and for your own work. Do not use it to break the law, to harm others, or to get around the limits on AI questions.</p>
  <h2>Your data</h2><p>Your data stays yours. Use only data you are allowed to use, and follow the rules of your employer.</p>
  <h2>Meetings</h2><p>Use meeting help only when everyone in the meeting knows about it and agrees. Laws on listening to and recording conversations differ from place to place. You are responsible for following them.</p>
  <h2>No guarantee</h2><p>COMPASS is provided as it is. Check its results before you make decisions with them. {OWNER.name} is not liable for losses that come from using it, as far as the law allows.</p>
  <h2>Ownership</h2><p>© {OWNER.since} {OWNER.name}. All rights reserved. Open-source parts keep their own licenses.</p>
  <h2>Contact</h2><p>Write to <Mail />.</p></>;
function Notices() {
  const [text, setText] = useState(''); useEffect(() => { void import('../../THIRD_PARTY_NOTICES.txt?raw').then((m) => setText(m.default)); }, []);
  return <><p>COMPASS uses the open-source software below. The companion’s figure is Particle Agent by Ahmed Raza. The typeface is Overpass.</p><pre tabIndex={0}>{text}</pre></>;
}
