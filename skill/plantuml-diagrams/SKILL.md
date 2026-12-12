---
name: plantuml-diagrams
description: Draw PlantUML and Mermaid diagrams (component, package, class, sequence, activity, flowchart) that come out readable on the first try, without tangled or overlapping arrows. Use it whenever you write or edit a ```plantuml or ```mermaid block, a .puml or .mmd file, or an architecture, dependency, class or flow diagram, and to check a diagram by rendering it to PNG and looking at it.
---

# Readable PlantUML and Mermaid diagrams

Diagrams tangle because of arrows, not boxes. A diagram with 22 boxes and 37 arrows is unreadable whatever the layout engine does; the same content as 12 boxes and 15 arrows with one group and two direction hints comes out clean. So the work happens before the diagram is written: pick one question, cut to a budget, then write it with a few layout hints and look at the result.

Follow the steps in order. Each one saves a render and a correction prompt later.

## 1. One question per diagram

Write the question the diagram answers as its title: `title Which way do the engine modules depend?` in PlantUML, `title:` in the frontmatter in Mermaid. If you cannot state one question, you are drawing an inventory; use a table instead.

| Question | Diagram | Language |
| --- | --- | --- |
| Which parts depend on which, which way? | component or package | PlantUML |
| What does one type contain and extend? | class | PlantUML |
| Who calls whom, in what order, for one use case? | sequence | Mermaid or PlantUML |
| What steps and decisions happen in one procedure? | activity or flowchart | Mermaid or PlantUML |
| Which states does one thing go through? | state | Mermaid or PlantUML |

If the repo already uses one language, use it. Otherwise Mermaid for flows (it renders without a server on GitHub, GitLab, Azure DevOps and Obsidian) and PlantUML for classes and for structure diagrams with more than a handful of boxes.

Under the diagram, write one line in italics: what it shows and what it leaves out on purpose (for example "every module also uses `core`, not drawn").

## 2. Plan the boxes and arrows, then cut

Before writing any syntax, list the boxes and the arrows the question needs, and count them.

| Diagram | Budget |
| --- | --- |
| Structure (component, package, class, flowchart) | about 12 boxes and 15 arrows |
| Sequence | 8 participants, 25 messages |
| Activity | 20 actions |

Over budget, cut in this order:

1. Arrows that do not answer the question. Put them in a table or a sentence under the diagram.
2. Dependencies that everything has (a utility module, a logger, a base class). Say so in the caption.
3. The reverse half of a two-way dependency: draw the main direction; if the cycle is the finding, mark the back edge (see the arrow rules).
4. Boxes that always appear together: merge them (`Map, WorldData`).

Still over budget, or the plan answers two questions: split into two diagrams, by subsystem or by question. For example "how a step reaches MapController" and "how an event script runs" instead of one overworld diagram with both.

## 3. Rules

**Arrows**

- One head per arrow. No two-way arrows (`<-->`, `<..>`): they hide which side depends on the other.
- Labels of at most 3 words, and only when the arrow is not obvious. No counts or numbers on arrows (put them in a table) and no multi-line labels.
- Fan-out: when one box points to more than 4 others, group the targets in a `package` (Mermaid: `subgraph`) and draw one arrow to the group, or list the targets inside the box.
- Solid for calls and ownership, dashed for signals, events and data reads. One extra color at most, with a meaning stated in the caption (for example red for edges that go against the layering).

**Boxes and groups**

- Short names: the type or module name and at most one second line.
- One level of `package`/`subgraph`. An arrow may point at the package itself. Never draw arrows from outside into a box nested two levels deep.
- Colors only when they carry meaning, at most 3, explained in the caption or a small legend.

**Direction and placement in PlantUML**

- Always set the direction: `top to bottom direction` when calls go down through layers, `left to right direction` for pipelines.
- `-->` places the target one rank further (below in top to bottom); `->` keeps both boxes on the same rank (side by side). Use this before anything else.
- Force the odd arrow with `-down->`, `-right->`, `-left->`, `-up->`. A back edge drawn with `-up->` keeps the layers in place instead of pulling a lower box up.
- Order boxes that have no arrow between them with hidden links: `a -[hidden]right- b`, `a -[hidden]down- b`. Use `together { ... }` to keep boxes side by side without drawing a frame.
- Declare boxes in reading order (top left first); Graphviz keeps declaration order within a rank.

**Direction and placement in Mermaid**

- Always write the direction: `flowchart TD` or `flowchart LR`.
- A longer link (`--->`, `-.->` with more dots) spans more ranks. `A ~~~ B` is an invisible link to place nodes.
- `direction LR` inside a `subgraph` only applies when no node of the subgraph is linked to the outside; otherwise it inherits the parent direction. Link the subgraph itself (`a --> groupId`) when you can.
- Labels go as `-->|label|`.
- Do not use `layout: elk` unless you know the renderer registers it. Obsidian's built-in Mermaid does not.

**PlantUML layout settings, tested** (PlantUML 1.2026.10 with Graphviz 14 on the diagrams in `examples/`)

| Setting | Result | Use |
| --- | --- | --- |
| `skinparam componentStyle rectangle`, `packageStyle rectangle`, `shadowing false` | flat boxes, easier to read | always, for structure diagrams |
| `skinparam linetype ortho` | more compact, but labels float away from their arrows and parallel arrows merge into one line | only for diagrams without arrow labels |
| `skinparam linetype polyline` | almost the same picture as the default | no gain, skip |
| `skinparam nodesep 50` / `ranksep 70` | only spreads the boxes, never removes a crossing | when labels touch each other |
| `!pragma layout elk` | crashed on every diagram, even with 3 boxes, and the server still answers HTTP 200 with an error image | do not use unless a trivial diagram renders on your server |
| `!pragma layout smetana` | renders without Graphviz | only when the server has no Graphviz |

A good start for a structure diagram:

```plantuml
@startuml
top to bottom direction
skinparam componentStyle rectangle
skinparam packageStyle rectangle
skinparam shadowing false
skinparam defaultFontSize 12
skinparam ArrowColor #555555
title Which way do the engine modules depend?

[GameComposition] as comp
package "runtime" as RUN {
  [core/flow] as flow
  [battle] as bt
}
[data/model] as model

comp -down-> RUN : creates
flow -right-> bt
bt -down-> model
model -[#C00000]up-> bt : loops back
@enduml
```

## 4. Render and look

Check the budget and render with the script next to this file (Python 3, no dependencies):

```sh
python3 scripts/diagram.py diagram.puml --server http://plantuml.example:8080
python3 scripts/diagram.py notes/design.md --block 2   # Nth fenced diagram of a note
python3 scripts/diagram.py flow.mmd                    # Mermaid, through mermaid-cli
python3 scripts/diagram.py diagram.puml --lint-only    # no renderer at hand
```

It prints the counts, a warning for every broken rule above (budget, `<-->`, long or numeric labels, nesting, fan-out, missing direction or title), and the path and size of the PNG. PlantUML renders by POSTing to the server (`--server` or `PLANTUML_SERVER`); syntax errors come back with their line, and crashes such as the ELK one are reported instead of saved as an image. Mermaid renders with `mmdc` (or the command in `MMDC`, for example `MMDC='npx -y @mermaid-js/mermaid-cli'`). PNGs go to a temp folder unless you pass `--out`. Never send diagrams with private content to public servers (plantuml.com, kroki.io, mermaid.live).

Without the script, the same render is one request:

```sh
curl -s -X POST --data-binary @d.puml -H 'Content-Type: text/plain; charset=utf-8' "$PLANTUML_SERVER/png" -o d.png
```

Fix every warning first; they cost nothing. Then open the PNG and look at it. Check:

| You see | Fix |
| --- | --- |
| Many crossings in one area | Too many arrows there: cut or split. Tuning settings will not fix it. |
| An arrow passes through a box or group it does not touch | Reorder declarations, or set that arrow's direction (`-down->`, `-right->`). |
| A long arc around the whole diagram | The arrow goes against the layering: draw it `-up->`, move one end with a hidden link, or cut it. |
| A label far from its arrow | Shorten or drop the label; drop `linetype ortho`. |
| Boxes that belong together are far apart | `together { }`, a hidden link, or the same package. |
| A very wide or very tall strip | Switch the direction, or split. |
| The PNG is 4096 px on one side | The server cropped it (`PLANTUML_LIMIT_SIZE`): split, or render SVG. |

Render once, then fix and render again at most twice (once when AI quota is tight). If it is still tangled after that, the diagram is too big: split it instead of tuning. Never hand over a diagram you have not looked at when a renderer is available; when none is, run `--lint-only` and say the diagram was not rendered.

## C# class diagrams

Do not read the whole codebase to draw classes. Generate the `.puml` files with `puml-gen` (the `PlantUmlClassDiagramGenerator` dotnet tool) and start from them:

- `-excludePaths` only takes exact relative paths, globs do nothing: list every `obj`, `bin` and `.godot` folder of each project.
- The output folder name gets substituted inside include paths, so give it a distinctive name (never a one-letter name like `t`).
- `-createAssociation` on a whole project can break PlantUML (`Cannot create X because it already exists` when a `struct` is declared after an association created it as a class). Without it the whole project renders as one unreadable strip tens of thousands of pixels wide.
- So draw one diagram per namespace, or write an `include.puml` by hand with the subset that answers the question, then apply the budget above (about 10 classes, only the members that matter).

## Examples

`examples/` holds redraws of two real tangled diagrams, made by following this skill:

- `modules.puml`: an engine's module dependencies. Before: 21 boxes, 37 arrows, nested packages, reference counts on arrows. After: 12 boxes, 15 arrows, one level of packages, back edges in red.
- `overworld-step.puml` and `overworld-event.puml`: one overworld diagram (21 boxes, 30 arrows, one box with 10 outgoing arrows) split into two questions, 9 boxes and 7 arrows, 10 boxes and 11 arrows. `overworld-step.mmd` is the first one in Mermaid.
