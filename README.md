# Understudy × Relate

An AI agent's end-to-end testing memory, kept as a graph in one Relate file,
so the agent can reach goals no recorded test covers by following how the
tests connect.

[Understudy](https://github.com/Jeffawe/UnderStudy) (`@jeffawe/understudy` on
npm) tests web apps from flows recorded once and remembered: you say "test
checkout" and it runs. It calls no model; the agent does the judging. This
entry puts its memory, and its planning, on Relate.

## Use case

Recorded tests are islands. "Log in", "add to cart", "check out" and "request a
return" each pass on their own, but nobody recorded "request a return as a new
shopper", and that test needs all four, in the right order, joined in the
right places. Working that out means following relationships:

- **Flows and the app states they need.** `request-a-return` only works when
  the shopper `has-order`; `check-out` makes that true but needs
  `cart-has-item`; `add-to-cart` makes that true. Walk the graph back from the
  goal and the plan falls out: `log-in → add-to-cart → check-out →
  request-a-return`.
- **Pages and the links between them.** `add-to-cart` starts on a product page
  (`/products/:id`) you can't just type in. The page map knows earlier runs
  went `Shop → Mugs → Stoneware mug`, so the plan clicks there, and trusts only
  links a run actually walked, never an agent's unchecked guess.
- **What memory is missing.** `apply-gift-card` needs `has-gift-card`, which
  no flow can make true (the code comes by email). In documents that's
  invisible; in the graph it's a state with edges in and none out, and
  Understudy says so before anything runs.

So an agent asked for a test nobody wrote gets a plan, the questions it must
answer ("this needs an order: which flow makes one?" with the answers already
found), and a run, all from connected memory.

## How it uses Relate

- **Mode: single file** (`demo/memory.rl`) for the memory, plus **in memory**
  for planning.
- **Why a single file:** the memory is something you keep, share and commit,
  like a lockfile. One `.rl` file holds every document Understudy stores and
  the graph between them; a fresh clone rebuilds everything from it. A Relate
  file opens in one process at a time, and Understudy is several (an MCP server
  that lives for hours, CLI commands that last seconds), so they work in a
  SQLite copy and a short-lived child process rewrites the `.rl` shortly after
  each change. Nothing outside the store adapter knows.
- **Why in memory for planning:** each plan loads one app's flows and pages
  into an in-memory Relate graph, asks it, and drops it. It can never disagree
  with memory, and it never holds a file.
- **What the graph models:**

  ```text
  (:Flow)-[:REQUIRES]->(:State)<-[:ESTABLISHES]-(:Flow)      what each flow needs, and makes true
  (:Flow)-[:STARTS_ON|ENDS_ON]->(:Page)                      where flows begin and end
  (:Page)-[:LINKS_TO {name, source}]->(:Page)                the page map; source = run | agent
  (:Flow)-[:CUT_FROM {steps}]->(:Flow)                       segments cut from a recording
  (:Flow)-[:EXTENDS]->(:Flow)                                a flow built on another
  (:Run)-[:PLANNED {at}]->(:Flow)   (:Run)-[:RAISED]->(:Finding)   what ran, and what it found
  ```

  The planner's questions are Cypher. The route between two flows, through
  links a run walked only:

  ```cypher
  MATCH p = ALL SHORTEST (:Page {sig: $from}) (()-[r:LINKS_TO WHERE r.source = 'run']->()){2,4} (:Page {sig: $to})
  RETURN [x IN relationships(p) | x.name] AS clicks
  ```

  The trust rule sits inside the pattern, so the search never follows an
  unchecked link.

## Setup and run

Needs **Node 22.13+**.

```bash
git clone https://github.com/Jeffawe/understudy-relate.git
cd understudy-relate
npm install
npx playwright install --only-shell chromium   # the headless browser runs use
npm run demo                                   # or: npm run demo -- --local
```

`npm run demo` (about a minute) works on a copy of `demo/memory.rl` and runs
the real CLI, printing each command:

1. `understudy flows small-goods`: the memory, rebuilt from the Relate file
2. `understudy graph small-goods`: the graph, and what memory is missing
3. `understudy run small-goods "request a return"`: the planner asks which flows
   make `has-order` and `cart-has-item` true (the demo answers as an agent
   would), joins four flows with a three-click route, and runs it headless
   against [Small Goods](https://small-goods.vercel.app), a small store built for
   this. `--local` serves the store from `demo/site` instead.
4. The run, read back from the Relate file with Cypher.

To query the memory yourself, install the [Relate CLI](https://relatedb.ai/docs/get-started/install):

```bash
relate query -d demo/memory.rl
```

```cypher
MATCH (f:Flow)-[:REQUIRES]->(s:State) OPTIONAL MATCH (m:Flow)-[:ESTABLISHES]->(s)
RETURN f.slug, s.name, collect(m.slug) AS madeBy;
```

With an agent: `.mcp.json` runs Understudy's MCP server on `demo/memory.rl`,
so an agent working in this folder can ask it to "request a return on
small-goods" and answer the planner's questions itself.

## Where the data lives

| Path | What |
| --- | --- |
| `demo/memory.rl` | **The Relate store**: Small Goods' memory, every flow, page, run and the graph |
| `demo/flows/` | How it was made: the scripts an agent drove, and its split of them into segments |
| `demo/site/` | Small Goods, the store under test (plain HTML, deployed on Vercel) |
| `src/store/relatedb.ts`, `src/store/relate-sync.ts` | Relate as a store: working copy, flush, rebuild |
| `src/plan/graph.ts`, `src/plan/relate.ts` | The planning questions, and their Cypher |

The memory was made with Understudy itself, against the live store:

```bash
understudy import small-goods demo/flows/buy-and-return.spec.ts   # the agent's script
understudy save <hash> "buy the stoneware mug and return it"     # proved by replaying it
understudy replay small-goods buy-and-return --allow-purchases    # links recorded as walked
understudy distill small-goods buy-and-return --save demo/flows/distill.json   # cut into segments
```

Everything else Understudy does (recording in Chrome, drift, findings, branch
variants, seven other databases) is in its
[main repository](https://github.com/Jeffawe/UnderStudy).
