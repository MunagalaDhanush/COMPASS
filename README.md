# COMPASS

COMPASS is a workspace for data analysts. It takes a message from management and goes with the analyst through six steps: request, data, query, visualize, report and present. A companion follows the work as it changes, warns about mistakes, suggests the next move and remembers why each number is right.

![The home page, with a 3D compass on a sea chart](docs/images/home.jpg)

## What it does

| Step | What you get |
| --- | --- |
| Request | The measure, period and questions behind a messy message, and a list of what was assumed |
| Data | A 3D map of the tables, which ones to trust, how they link, and which columns are personal |
| Query | A SQL editor on a real database, live advice on half-written SQL, and checks on every result |
| Visualize | A chart that fits each result, plus measures, links and a page plan for Power BI |
| Report | A first draft for leaders, finance or your team, as PowerPoint, PDF or a web page. Numbers that are not in the results are flagged |
| Present | Practice with likely questions, and open help in the meeting once everyone has agreed |

![The Data step](docs/images/data.jpg)

You can explore a made-up coffee company with about 50,000 rows, or add your own CSV files.

## Privacy

Files, queries and reports stay in the browser, and the database runs there too (SQLite compiled to WebAssembly). It can only read. If you add an AI key, questions the companion cannot answer by itself are sent with table names, the brief and parts of the results. Whole tables are never sent.

## Accuracy

- The SQL that COMPASS writes was compared with totals counted row by row in plain code, for 6 measures, 4 regions and the whole company, over 3 periods.
- Every measure runs with every grouping it allows, and the parts add up to the total.
- The Power BI formulas and the SQL for other databases follow the same rules, but they were not run in those tools.
- COMPASS does not connect to live databases yet.

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev      # the site and the API
npm test         # the engine and the API
npm run build    # the finished site in dist/
```

AI is optional. Copy `.env.example` to `.env` and add a Gemini key.

## Folders

| Folder | What is in it |
| --- | --- |
| `engine/` | Reading requests, writing and reviewing SQL, findings, Power BI measures, reports, meeting help and the companion's advice. No browser code |
| `src/` | The interface. `three/` has the 3D scenes and `steps/` the six steps |
| `server/` | One small API for AI answers, with limits. Each AI statement must quote its source |
| `tests/` | Tests for the engine and the API |

## Credits

Designed by Dhanush Munagala. The companion's figure is [Particle Agent](https://21st.dev/@movin/components/particle-agent) by Ahmed Raza (MIT). Other open-source parts are listed in `THIRD_PARTY_NOTICES.txt`.

© 2026 Dhanush Munagala. All rights reserved. See `LICENSE`.
