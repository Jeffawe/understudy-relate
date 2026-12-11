# Understudy × Relate

An AI agent's end-to-end testing memory, kept as a graph in one Relate file,
so the agent can reach goals no recorded test covers by following how the
tests connect.

[Understudy](https://github.com/Jeffawe/UnderStudy) (`@jeffawe/understudy` on
npm) tests web apps from flows recorded once and remembered: you say "test
checkout" and it runs. It calls no model; the agent does the judging. This
entry puts its memory on Relate, and asks the graph how flows connect.

## Use case

Recorded tests are islands. One recording logs in and applies a gift card;
another buys a mug and returns it. Nobody recorded "pay with store credit, then
return the order", yet it is those two recordings, cut into segments and put
back together in a new order. Understudy keeps that new test as a list of
references to the segments, so when one changes, every test built on it
follows. Putting it together safely means following relationships:

- **Pages and the links between them.** One segment ends on `/account`; the
  next starts on the home page. The page map knows what runs have clicked to
  get from one page to another, so the gap is bridged by those clicks: one
  click by any link it knows, or up to four in a row when a run actually walked
  each of them, never an agent's unchecked guess. With no known click, a plain
  address is the fallback.
- **Flows and the app states they need.** `request-a-return` only works when
  the shopper `has-order`; `check-out` makes that true but needs
  `cart-has-item`; `add-to-cart` makes that true. When a test is built from
  parts, the graph checks each part's needs against what the parts before it
  make true, and names what's left.
- **What memory is missing.** `apply-gift-card` needs `has-gift-card`, which
  no flow can make true (the code comes by email). In documents that's
  invisible; in the graph it's a state with edges in and none out, and
  Understudy says so before anything runs, so the agent asks the user instead
  of guessing.

So an agent asked for a test nobody wrote names the pieces, and gets back a
proven flow, the steps that join them, and the states it must ask about, all
from connected memory.

## How it uses Relate

- **Mode: single file** (`demo/memory.rl`) for the memory, plus **in memory**
  for the graph questions.
- **Why a single file:** the memory is something you keep, share and commit,
  like a lockfile. One `.rl` file holds every document Understudy stores and
  the graph between them; a fresh clone rebuilds everything from it. A Relate
  file opens in one process at a time, and Understudy is several (an MCP server
  that lives for hours, CLI commands that last seconds), so they work in a
  SQLite copy and a short-lived child process rewrites the `.rl` shortly after
  each change. Nothing outside the store adapter knows.
- **Why in memory for the questions:** each question loads one app's flows and pages
  into an in-memory Relate graph, asks it, and drops it. It can never disagree
  with memory, and it never holds a file.
- **What the graph models:**

  ```text
  (:Flow)-[:REQUIRES]->(:State)<-[:ESTABLISHES]-(:Flow)      what each flow needs, and makes true
  (:Flow)-[:STARTS_ON|ENDS_ON]->(:Page)                      where flows begin and end
  (:Page)-[:LINKS_TO {role, name, source}]->(:Page)          the page map; source = run | agent
  (:Flow)-[:CUT_FROM {steps}]->(:Flow)                       segments cut from a recording
  (:Flow)-[:BUILT_FROM {at}]->(:Flow)                        a flow built from parts, in order
  (:Run)-[:RAN]->(:Flow)   (:Run)-[:RAISED]->(:Finding)      what ran, and what it found
  ```

  The questions are Cypher. The route between two parts, through links a run
  walked only:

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

`npm run demo` (under a minute) works on a copy of `demo/memory.rl` and runs
the real CLI, printing each command:

1. `understudy flows small-goods`: the memory, rebuilt from the Relate file
2. `understudy graph small-goods`: the graph, and what memory is missing
3. `understudy build small-goods "pay with store credit and return it" log-in
   apply-gift-card find-the-stoneware-mug add-to-cart check-out
   request-a-return --no-verify`: six segments from two recordings, saved as
   one flow (unproven until it runs). The gap between the recordings is joined
   with a plain address, `navigate to /`: no run ever clicked from `/account`
   back to the home page, so the page map has no click to offer here. Where it
   has one, the bridge is that click. It also names `has-gift-card` as a state
   no part makes true (the demo account has a card).
4. `understudy run small-goods "pay with store credit and return it"
   --allow-purchases`: the new flow, end to end, headless against
   [Small Goods](https://small-goods.vercel.app), a small store built for this;
   a passing run proves it. `--local` serves the store from `demo/site` instead
   and adds `--base-url` to point the run at it.
5. The flow's parts, where each was cut from, what each needs, and its run,
   read back from the Relate file with Cypher.

To query the memory yourself, install the [Relate CLI](https://relatedb.ai/docs/get-started/install):

```bash
relate query -d demo/memory.rl
```

```cypher
MATCH (f:Flow)-[:REQUIRES]->(s:State) OPTIONAL MATCH (m:Flow)-[:ESTABLISHES]->(s)
RETURN f.slug, s.name, collect(m.slug) AS madeBy;
```

With an agent: `.mcp.json` runs Understudy's MCP server on `demo/memory.rl`,
so an agent working in this folder can recall a flow, build a new one from
parts (`understudy_save` with `from`), and run it.

## Where the data lives

| Path | What |
| --- | --- |
| `demo/memory.rl` | **The Relate store**: Small Goods' memory, every flow, page, run and the graph |
| `demo/flows/` | How it was made: the scripts an agent drove, and its split of them into segments |
| `demo/site/` | Small Goods, the store under test (plain HTML, deployed on Vercel) |
| `src/store/relatedb.ts`, `src/store/relate-sync.ts` | Relate as a store: working copy, flush, rebuild |
| `src/plan/graph.ts`, `src/plan/relate.ts` | The graph questions, and their Cypher |
| `src/flows/parts.ts`, `src/flows/bridge.ts` | Flows built from parts, and the bridges between them |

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
