# Data Structures Lab

The lab is an **authored operation model**, not a recorded Python program. Every
step you see was produced by applying one operation to a plain JavaScript state
and snapshotting the result. The page says so in its badge, and the separation
is the same one the Python canvas keeps: the model never runs Python, and the
drawing never invents a value or an event.

Source: `src/datastructures/`. The page lives at
`/visualizer/data-structures/:type`; lessons can deep-link a prepared dataset
with `?preset=<id>`.

## Registry

`model.js` is the registry: each structure declares a name, a blurb, a starting
state, the operations the page offers (with typed fields and defaults), and a
`run(state, op, input)` function that returns `{ state, frames }` or `{ error }`.

| Structure | Operations |
|---|---|
| Array | append, insert, remove, search, resize, clear |
| Linked list | prepend, append, remove, search, traverse, traverse backward, mode (singly/doubly), make cycle, break cycle, detect cycle |
| Stack | push, pop, peek, search |
| Queue | enqueue, dequeue, peek, mode (simple/circular/priority) |
| Binary search tree | insert, search, delete, in-order |
| Graph | add node, remove node, add edge, remove edge, set start, direction, breadth-first, depth-first |
| Hash table | insert/update, search, contains, delete, update value, clear, load dataset, apply settings, resize, force rehash |

An **error** leaves the state untouched and says why. Capacity, duplicate keys,
missing keys, an invalid index, a bad cycle target, an unreachable start node
and a capacity that would lose entries are all refused rather than repaired
silently.

## Frames are snapshots

`frames.js` defines one frame shape shared by every structure:

```js
{ state, text, marks, detail }
```

- `state` is a deep clone. Back, Next and the slider draw a past frame directly,
  so a highlight from a later step cannot survive and no inverse operation has
  to exist.
- `text` is one sentence about what happened. It is written by the operation,
  not by a second narrator.
- `marks` names keys in the drawing: `active`, `compare`, `done`, `found`,
  `collision`, `inserted`, `deleted`, `tombstone`.
- `detail` is structured, optional data for the readout (raw hash, bucket,
  probe count, load factor, tombstone flag). It is the same object the drawing's
  journey chips read, so the sentence and the numbers cannot disagree.

Applying a new operation always starts from the structure's final recorded
state, so a half-seeked playback cannot fork into a state that never happened.

## The shared tree engine

`tree.js` holds the pure helpers the tree structures share: `height`,
`balanceFactor`, `rotateLeft`, `rotateRight`, `inorder`, `minNode`,
`maxNode`, `inorderSuccessor` and `checkInvariants`. The invariant checker
returns a list of named violations (search order, duplicate values, duplicate
ids, and — when asked for AVL — stored heights and `|bf| > 1`) instead of a
boolean, so a failure says what is wrong.

Nodes may carry an `id` assigned from a counter in state, never from a clock or
randomness. Ids survive rotations, which is what lets the view keep a node the
same node while it moves. The plain BST predates ids and uses its value as the
key; both go through the same layout.

`layoutTree(root, { keyOf })` is the one layout for BST, AVL and Splay. x is
the node's in-order rank and y its depth, so the result is deterministic and a
rotation keeps every x (rotations preserve in-order) while nodes move only
vertically. Coordinates are in the same box the BST has always drawn:
`width = max(280, n × 64)`, `height = (depth + 1) × 76 + 24`, a single node
centred. `tree.test.mjs` pins the old BST coordinates for an empty, single,
chain, full and mixed tree and fails if the shared layout drifts by even a
fraction, so the BST view cannot change quietly.

## AVL insertion

`avl.js` keeps the AVL state as `{ root, nextId }`. Every node stores its
`value`, its `left`/`right` child, its `height` (a leaf is 1) and an `id` from
that counter; heights are recomputed by the operation, never estimated by the
view. A rotation uses the pure `rotateLeft`/`rotateRight` helpers from
`tree.js`, so the frame that follows can also carry the pre-rotation tree in
`detail.before` for a ghost outline.

The frame story is one idea per frame:

1. **Descent** — each compared node is marked, with the sentence saying which
   way and why (`Compare 42 with 30: go right.`).
2. **Insert as a leaf**, marked `inserted`. The stored ancestor heights are
   already correct in this frame, so every snapshot is a valid tree.
3. **Walk up** from the new leaf. Each ancestor shows its real height and
   `bf = height(left) − height(right)`; a node with `|bf| ≤ 1` is marked `done`.
4. **The first `|bf| = 2` ancestor** is `z`. Its heavy child is `y` and the
   grandchild on the path is `x`. The four cases are named from the real
   layout: LL and RR (the grandchild on the outside) need one rotation; LR and
   RL (the grandchild on the inside) need two.
5. **Rotations** are before/after frames. The before frame names the case and
   says which pointers will change; the after frame shows the result. A double
   rotation is two rotations, each with its own before and after frame, never
   one jump. `detail.rotation` records `{ kind, pivot, from, to }`, and
   `detail.roles` records the ids of `z`, `y` and `x`, so the legend and the
   drawing read the same roles.
6. **The walk stops after one rotation.** An insertion never needs a second
   rotation event, and the final frame says so: `Balanced. 7 nodes, height 3.
   One rotation was enough; an insertion never needs a second.`

A duplicate is refused with a `found` frame: the sentence says the value is
already in the tree, the state is exactly what it was, and no id is consumed.
`state.nextId` is deterministic, so replaying the same insertions produces the
same ids and the same story.

## AVL deletion

`deleteFrames(state, value)` is the other half of the story and shares the same
`{ root, nextId }` state. The search marks the compared nodes and then marks the
node to remove as `target`. The sentence names its shape before anything moves:
leaf, one child, or two children.

- **A leaf** is unlinked; its parent's pointer becomes null.
- **A one-child node** is replaced by that child, so the search order is kept.
- **A two-children node** is replaced by its in-order successor: walk right once
  and then left to the smallest value, which is marked `successor`. The copy is
  announced while the tree is still valid, and only then is the key copied and
the successor's own node unlinked (its right child, if any, takes its place).
  The frame after both changes carries `detail.ghost = { id, value }`, so the
  view can strike through the old key above the node that now holds the new
  one. A snapshot is never a tree with two copies of one key.

Every deletion then walks from the parent of the removed node to the root. Each
ancestor shows its real height and balance factor; a balanced node is marked
`done`, and the first unbalanced one is `z` with `y` its heavy child and `x` the
grandchild that names the case. Rotations are the same visible before/after
pairs as insertion, and `detail.after` marks the frame that shows a turn's
result (the "Now rotate" announcement carries `before` but not `after`).

Two things differ from insertion, and both are tested:

1. **The heavy child is not necessarily on the search path.** Deleting on one
   side can make the other side heavy, so the first turn of a double rotation is
   applied through `z` directly rather than assuming the next path entry is `y`.
2. **The walk does not stop at the first rotation.** A deletion can shorten a
   subtree enough to unbalance the next ancestor, so the climb continues to the
   root and may rotate more than once. A heavy child with balance factor 0 still
   needs only one rotation, and the case sentence says so.

A value that is not in the tree is not an error: the story ends with
`… is not in the tree, so nothing is deleted`, and the state (including
`nextId`) is untouched. Deleting the last node leaves `{ root: null }` and a
final `The tree is empty.` frame.

## AVL datasets and the registry

`model.js` registers `avl` as a structure with `{ root: null, nextId: 1 }` as
its starting state and three operations: `insert`, `delete` and the advanced
`load`. The page, the structure switch and the index all read `STRUCTURES`, so
the registry entry is the only wiring a new type needs.

`AVL_PRESETS` in `avl.js` holds three authored datasets:

| Preset | Keys | What it shows |
|---|---|---|
| `balanced` | 15, a perfect tree | Every insert is balanced; no rotation |
| `sorted` | 1–10 ascending | A rotation on the way up; height stays 4 |
| `zigzag` | 7 | One LR and one RL double rotation |

`loadFrames` builds each preset from an empty tree by replaying `insertFrames`,
so the loaded tree is a tree the operation model actually built and every step
of its construction is real frames, not a hand-authored picture. Loading
replaces the current tree rather than merging into it, and the same dataset
always produces the same ids. A lesson can deep-link to one with
`?preset=zigzag`.

## Tree view aids

On an AVL node the view prints two small badges: `h<height>` and `bf <balance
factor>`. Both are read from the heights the engine stored on the node, never
recomputed by a walk, so a rotation frame and its readout cannot disagree. A
node with `|bf| > 1` shows a warning glyph as well as the number and the
colour, so the imbalance is not signalled by colour alone.

The readout under the drawing is built by `treeDetailRows(detail)` in
`treeDetail.js`, a pure mapping with its own tests: phase, case, roles,
rotation (`kind at pivot (from → to)`, with `root` for a root pivot), delete
case (`kind` on target/delete frames, or an explicit `deleteCase`), path,
height and balance. It prints the frame's numbers verbatim; it never walks the
tree, adds heights or derives a balance factor. Absent fields are omitted, and
real zeros are shown.

The role legend below the tree lists only the roles marked in the current
frame, and each chip repeats its role in border shape (z solid, y dashed, x
dotted) so the legend works without colour.

## Splay tree

A splay tree stores no balance. Every operation is a search descent followed by
rotations that lift the accessed node — or, on a miss, the last node visited —
to the root. `splay.js` authors those rotations as steps:

- **zig** — the parent is the root; one rotation lifts the node.
- **zig-zig** — node and parent lean the same way; the grandparent rotates
  first (the parent moves up), then the parent rotates.
- **zig-zag** — they lean opposite ways; the parent rotates toward the node,
  then the grandparent does.

Each rotation frame records `splay`/`case`, `roles` (`z` is the accessed node,
`y` its parent, `x` the grandparent), the `rotation`, the rotation count so far,
the node's current `depth`, the `remaining` levels to climb, and the tree from
before the turn. The readout prints depth, levels left and rotations, so the
countdown and the cost of an access are visible rather than inferred.

A hit is splayed after the search. A miss splays the last node visited and the
final frame says the key is absent. An empty tree records one miss.

Insertion descends like a search, attaches the new leaf, then splays it to the
root by the same rules; the insert frame and the rotations that follow it show
the node moving. A duplicate is refused before anything is attached: the state
is unchanged, no node id is consumed, and the final frame says the tree keeps
one copy.

Deletion also starts with a splay. Once the key is the root, one missing side
makes the other side the tree. With two children, the largest key in the left
subtree is splayed to the root of the whole tree; the doomed key ends up as its
right child with no left child, so unlinking it is one pointer change. Every
frame in that sequence is a real BST with every surviving key, and a missing
key is splayed like a search miss and reported as not deleted.

The lab registers `splay` with Insert, Find, Delete and Load dataset. Four
datasets (`zig`, `zigzag`, `zigzig`, `worked`) are replayed from an empty tree
through real insertions, so each ends with its last inserted key at the root.
`npm run test:js` also runs a seeded sweep of more than 6,000 find/insert/delete
operations, checking search order, unique ids, the expected node count, an
accessed key at the root and that the last frame equals the engine state.

A rotation frame also carries the tree from before the turn in
`detail.before`. The view uses it twice: as a dashed outline of where each node
came from, and as the **Before** pane of a rotation card whose **After** pane is
the frame's own state. Both panes use the real keys and the same role shapes,
so the card is a comparison, not a second drawing.

Nodes glide by id: each `<g>` keeps its React key and moves with a 280 ms CSS
transform, so a rotation slides the same node rather than replacing it. The
edges are redrawn. Under `prefers-reduced-motion: reduce` the transition is
removed and the playhead jumps, but the ghost outline and the card stay: they
are recorded data, not animation.

`npm run check:browser` drives the Splay page itself: it loads the right-chain
dataset, finds the deepest key (a zig-zig card with the role legend), checks
the rotation count and the countdown, then a miss, an insert and a refused
duplicate. On the worked dataset it records one access containing zig-zag,
zig-zig and zig, then deletes a two-children key and steps into the split/join
frame and back out. It also checks a missing delete, both themes, reduced
motion and the 390 px layout.

## Comparing the two trees

The AVL and Splay pages have a **Compare** button that builds both trees from
the same insertion sequence and puts them side by side. The sequence is the
page's own dataset when the URL carries a preset (`?preset=sorted`); otherwise
it is that page's default (AVL `zigzag`, Splay `worked`). A dataset that
belongs to the other lab is not a preset this page can build, so it falls back
to the default rather than being guessed at.

Each pane is drawn by the same `MiniTree` the rotation card uses, from the
state the real `insertFrames` returned for that type. The line under it is
measured from that state: tree height (walked from the root, not the stored AVL
bookkeeping), root key, key count, and the number of rotation frames the
engine recorded while building. Nothing in the comparison is derived from the
other tree or from the source text.

The panel is a dataset comparison, not a second playhead: it always shows the
sequence named in its caption, whatever the user has done to the tree since.
Synchronised stepping is not offered. The button carries `aria-expanded`, and
the panel stacks to one column at 390 px.

Opening the panel asks one question before it draws: **which tree will be
shorter?** The choices are AVL, Splay and "the same height", plus **Show without
predicting** so the comparison is never gated behind a guess. The guess is
scored against the measured heights only, and the verdict always states the
real result ("Not quite. You predicted Splay. AVL is shorter: height 3 vs 6."),
so a wrong guess still teaches the comparison. Changing the guess updates the
verdict; closing the panel forgets it.

Both SVGs stay `aria-hidden`. The panel instead carries one visually hidden
sentence with the same facts — the sequence, each tree's keys, height, root and
build rotations, and which is shorter — in a persistent `aria-live="polite"`
region, prefixed with whether the prediction was correct. The answer appears
there when the panels are revealed, not before.

`npm run check:browser` drives the panel on both pages: the toggle and its
`aria-expanded`, the caption naming each page's own dataset, that no pane,
verdict or spoken summary appears before a guess, a wrong guess with its
pressed button and the exact live sentence, a correct guess, "Show without
predicting", a theme switch while the panel is open, reopening after a close
asking again, the AVL page's zig-zag preset scoring its own built trees, and
the stacked 390 px layout.

## Hash table semantics

Keys are exact, case-sensitive strings (trimmed, at most 24 characters). Values
are strings. An integer-looking key (`-?\d+`) uses its integer value for the raw
hash; any other key uses the sum of its character codes, unless the hash
function says otherwise.

| Hash function | Raw hash |
|---|---|
| Division | integer value, or the character-code sum |
| Multiplication | same, then `floor(capacity × frac(raw × 0.618…))` |
| Polynomial | rolling `h = h × 31 + code` as an unsigned 32-bit integer |
| First character | the first code point only (deliberately poor) |
| Universal | the integer encoding `k`; the family turns it into an index |

`bucketIndex()` is the only place a raw hash becomes an index, so a displayed
calculation can never disagree with the state that is changed. Division,
polynomial and first-character use a true modulo; multiplication uses the
golden-ratio fractional part.

### Universal hashing

Universal hashing is a family of functions rather than one function:
`h(k) = ((a × k + b) mod p) mod m`, with `p = 101` (prime and above
`MAX_CAPACITY`, so `mod p` and `mod m` stay different jobs) and `m` the table's
current capacity. A seed picks the family member deterministically with integer
arithmetic only: `a = 1 + ((seed × 37 + 11) mod (p − 1))`, `b = (seed × 53 + 7)
mod p`. `a` is never zero, `a` and `b` stay inside `0..p−1`, and the same seed
always reproduces the same parameters. Seeds are whole numbers from 0 to 100;
the default is 17.

`k` is the same integer encoding the other arithmetic functions use (an
integer-looking key's value, otherwise the character-code sum). The parameters
live in state, so they survive inserts, deletes, automatic growth, a manual
resize and a forced rehash. Changing the seed is a parameter change and is
rehashed explicitly with a frame that names the new seed and `a`/`b`/`p`; a
seed typed while another hash function is selected is refused rather than
silently ignored.

The family bounds the chance of a collision when parameters are chosen from it.
A fixed seed still collides for some key pairs, and changing the seed does not
have to move every key, so the lab never claims either.

### The formula breakdown

`hashBreakdown(hashFn, key, capacity, params)` returns the intermediate
arithmetic as data — the input, each character's code and running sum or
accumulation, the multiplication constant and fraction, the division remainder
and quotient, the final index, and for universal hashing both moduli — plus the
formula string and the term each step is working on. Every hash frame carries
the same object in `detail.breakdown`.

The panel under the buckets renders that object; it never evaluates a formula
of its own. Stepping marks the matching formula term, the key field calls the
same engine function, and Reset returns to the key the current step used. A test
pins each breakdown's last accumulation to `rawHash()` and its index to
`bucketIndex()` for every hash function, several capacities and integer,
negative and string keys.


`hashStep()` is used only by double hashing:
`1 + (|raw| mod (capacity − 1))`. The `1 +` guarantees a non-zero step.

### Strategy contracts

| Strategy | Placement | Lookup stops at | Deleting |
|---|---|---|---|
| Separate chaining | append to the bucket's chain | the end of the chain | removes the entry; chain closes up |
| Linear probing | next slot, wrapping | the first empty slot | writes a tombstone |
| Quadratic probing | base + `i + i²`, wrapping | the first empty slot | writes a tombstone |
| Double hashing | base + `i × step`, wrapping | the first empty slot | writes a tombstone |
| Robin Hood | next slot, wrapping; a key that has probed further than the resident takes the slot and the resident continues | the first empty slot, or a resident closer to home than the probe | shifts later cluster members back one slot; no tombstone |

Robin Hood's displacement is real state, not a relabelled linear probe:
`probeDistance()` measures `(slot − home) mod capacity`, the insert swaps when
the carried key's distance is greater than the resident's, and the frame that
does it is marked `swap` and names the displaced key. A lookup stops early when
a resident's distance is smaller than the probe's, because no later key in that
cluster can be further out. Deletion empties the slot and slides each following
member back while its distance is positive, so keys stay reachable and
`tombstones` stays 0. The table is never left mutated by a failed insert: a full
table is checked before any displacement cascade starts. Slots show their
distance as `d0`, `d1`, and so on.

A verifier may check the invariant per cluster — distances do not decrease
along a contiguous run of occupied slots, wrapping included — and the tests pin
the exact placement, the swap marks, the early exit, the backward shift and the
failed full-table insert.

Two honest limits are part of the contract, not bugs:

- **Quadratic probing may not reach every slot.** The offset sequence can repeat
  before it has visited the table. The model then reports that every *reachable*
  slot was inspected and refuses the insert instead of jumping to a slot the
  key's own probe sequence would not use. Grow the table or change strategy.
- **Double hashing requires a prime capacity.** Every step from 1 to
  `capacity − 1` is then coprime with the capacity, so the walk reaches every
  slot. The model refuses a non-prime capacity and grows to the next prime
  rather than doubling.

### Tombstones

Open addressing cannot write an empty slot on delete: a lookup stops at the
first empty slot, so emptying a slot in the middle of a probe path would make a
later key unreachable. A delete writes `{ tombstone: true }` instead.

- A lookup walks past a tombstone.
- An insert remembers the first tombstone it passes, keeps probing to an empty
  slot (or until the path repeats), and only then reuses that tombstone.
- Tombstones are not keys: they do not count towards the load factor, but they
  do occupy slots and lengthen probes. A rehash drops them.
- Chaining needs no tombstones; its delete removes the entry.

### Load factor, threshold and growth

`load = count / capacity`. The default threshold is `0.75`; `Apply settings`
accepts `0.10–2.00`, and open addressing is capped at `0.95` because it needs a
genuine empty slot. Chaining may use a threshold above 1.00, which is how the
lab demonstrates a load factor above 1.

Growth is checked after an insert (and once after a dataset load), never during
a probe:

- Chaining, linear and quadratic double the capacity.
- Double hashing moves to the next prime.
- The maximum supported capacity is 97; growth stops there instead of failing.

A resize is a **full rebuild**: the old table is kept as a `before` strip while
the new one is allocated, every key is reinserted with the new capacity, and the
final frame states that all keys are reachable. Indices are never copied.
`Force rehash` does the same at the current capacity, which is the way to drop
tombstones.

### Prediction challenges

Two cards below the table ask the learner to predict before the engine answers.
`predictInsert()` and `predictResize()` clone the state and run the real
`insertCore()` (and the real `maybeGrow()`), so the checked answer is never an
estimate:

- **Predict the next slot** — home bucket plus the probe rule of the current
  strategy. For Robin Hood the prompt distinguishes the first probe from the
  final placement, because a swap can move the key past it.
- **Will it resize?** — compares the post-insert load to the threshold. The
  growth check runs only after a *new* key is placed; updating a key already
  stored does not change the count and never triggers growth. A full table
  cannot grow.

Each card's **Replay** button runs the lab's real operation through the same
path as the buttons above, so the prediction and the animation agree.

### Presets

Datasets live in `HASH_PRESETS` so a lesson cannot invent one the engine
rejects. A preset may name the strategy it needs — the `deletions` preset must
load as open addressing, or no tombstone would ever appear.

| id | Story |
|---|---|
| `sparse` | few keys in a large table |
| `crowded` | many keys in a small table (grows on load) |
| `colliders` | keys with identical character sums |
| `linear`, `quadratic`, `double` | the same colliding keys under each probing strategy |
| `clustering` | linear probing with a growing cluster |
| `sequential` | sequential integer keys |
| `updates` | one key updated three times |
| `deletions` | open-addressing deletes that leave two tombstones |
| `resize` | a workload that crosses the threshold |

## Complexity

| Operation | Expected / average | Worst case |
|---|---|---|
| Insert | O(1) under a good hash and bounded load | O(n) |
| Search / contains | O(1) under the same assumptions | O(n) |
| Delete | O(1) under the same assumptions | O(n) |
| Update | O(1) under the same assumptions | O(n) |
| Rehash / resize | O(n) | O(n) |

The comparison table below the lab reports **measured operation-model counts**
(entries or slots inspected, and inspections that found a different key) for all
four strategies on the same workload. It deliberately turns resizing off so the
strategies answer the same question. These are not timings: timing a tiny table
in a browser measures noise.

## What this lab does not do

- No Robin Hood hashing, cuckoo hashing, incremental rehashing or universal
  hashing. They are separate designs with their own trade-offs and are recorded
  as a follow-up, not quietly implied.
- No cryptographic hash and no adversarial-collision resistance. The hashes are
  deterministic teaching functions; values are not secret and keys are not
  large.
- Keys and values are short strings, capacity is capped at 97, and a resize is
  one visible rebuild rather than an incremental migration.
- The priority queue is a stable sorted-array teaching model, not a binary heap.

## Tests

- `tree.test.mjs` — the shared layout against the old BST coordinates (pinned
  by value), in-order x ordering, non-overlap, rotation stability, 31 nodes and
  a 31-node chain, plus every pure helper, ids and the invariant checker.
- `avlInsert.test.mjs` — LL, RR, LR and RL with their before/after rotation
  frames, one rotation event per insertion, a sorted 20-key tree staying at
  height 5, deterministic ids, duplicate refusal and frame validity.
- `treeDetail.test.mjs` — the frame-detail mapping: only tree frames get rows,
  values are printed verbatim (a deliberately wrong height proves no
  recalculation), root pivots, the delete classification, omitted fields and
  real zeros, no mutation, and a real rotation frame.
- `splaySearch.test.mjs` — the three splay steps and their counts: a zig, a
  zig-zig whose grandparent rotates first, a zig-zag with both directions, the
  depth/remaining countdown, hit and miss splaying, the before trees, the
  engine state on the last frame, determinism and no mutation.
- `splayInsert.test.mjs` — the first insert, splaying a new leaf, zig-zig and
  zig-zag during insert, the refused duplicate leaving state and ids untouched,
  the rotation count, deterministic ids and the dispatcher.
- `splayDelete.test.mjs` — the only node, a missing key, both empty-side
  branches, the two-children join through the left maximum, valid intermediate
  BSTs, ids, determinism and the last frame.
- `splayPresets.test.mjs` — the registry entry, every dataset ending at its
  expected root, loading replacing the old tree, the end-to-end operations and
  searching a seeded tree.
- `treeCompare.test.mjs` — both engines build the same key set from several
  sequences; sorted inserts stay shallow in AVL but become a chain in Splay;
  every fact equals the built state and the recorded rotation frames; the
  shorter tree and prediction verdicts (including a Splay-wins sequence and a
  draw); verdict text and the spoken summary never say "undefined"; datasets,
  their fallback, determinism and refusals.
- `splaySweep.test.mjs` — 260 seeded sequences (6,240 operations) plus seeded
  runs: order, id and count invariants, accessed key at the root, last-frame
  equality and deterministic replay.
- `avlPresets.test.mjs` — the registry entry and its operations, every dataset
  building a valid AVL tree with deterministic ids, the balance cases each
  preset promises, loading replacing instead of merging, and refusal of an
  unknown dataset.
- `avlDelete.test.mjs` — leaf, one-child and two-children removal, a successor
  with its own right child, the copy ghost, a missing value, an empty tree, a
  cascading rebalance across two ancestors, the balance-factor-0 heavy child,
  a double rotation's real pivots, valid heights on every frame, and
  determinism. The rotation-heavy scenarios were checked against a randomized
  sweep of insertions and deletions for AVL invariants.
- `hashTable.test.mjs` — every hash function, every strategy, probes, tombstone
  reuse, growth policies, resizes, presets, determinism, and the invariant that
  every stored key can be read back.
- `structures.test.mjs` — array resize/clear, doubly linked traversal and cycle
  detection, stack search, circular/priority queues, BST deletion, graph editing
  and direction.
- `model.test.mjs` — registry shape, refusal without partial state, independent
  snapshots.
- `lessons.test.mjs` — a lab lesson names a real structure and a real preset.
- `npm run check:browser` drives the real page: the hash journey, chaining vs
  all three probe strategies on the same keys, tombstones, the before/after
  strip during a resize, the predict-the-bucket check, and a seeded lesson link.
  On the AVL page it steps into an LR double rotation and back again, checks
  the before/after card, the ghost outline, the warning text on an unbalanced
  node, a two-children delete ghost with Back/Next, node separation, the 390 px
  layout, both themes and reduced motion. On the Splay page it checks the
  zig-zig and zig-zag cards, the rotation-count climb and countdown, hit, miss,
  insert and duplicate, the two-children delete join with Back/Next, a missing
  delete, both themes, reduced motion and the 390 px layout.
