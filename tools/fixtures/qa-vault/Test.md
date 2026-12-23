---
created: '2026-11-23 20:49:45'
updated: '2026-11-23 20:57:12'
---


## title: Obsidian Feature Test tags: [test, obsidian/demo, markdown] aliases: [md-test, feature-test] created: 2026-07-19 status: draft cssclass: wide-page

# Obsidian Full Feature Test

> This file exists to stress-test rendering. Skipping headings/bold/lists — you know those. Every section below explains the _Obsidian-specific_ or _advanced markdown_ thing it demonstrates.

## 1. Frontmatter (YAML properties)

The block at the very top between `---` lines is **frontmatter**. Obsidian reads it as structured "Properties" (visible in the Properties panel above the note). `tags`, `aliases`, and `cssclass` are special keys Obsidian understands natively:

- `tags:` — same as inline `#tags`, just centralized
- `aliases:` — alternate names this note can be found/linked by
- `cssclass:` — applies a custom CSS class to this note if your theme/snippet defines one
- any other key (`status`, `created`) is just custom metadata you can query with Dataview later

## 2. Tags

Inline tags: #test #project/active #project/active/subtask

Note the `/` — that creates a **nested tag hierarchy** (`project` > `active` > `subtask`), browsable in the Tags pane like folders. Click any tag to see every note sharing it.

## 3. Internal links (wikilinks)

- Basic link: [[Some Other Note]]
- Link with custom display text: [[Some Other Note|click here instead]]
- Link to a heading inside a note: [[Some Other Note#A Heading]]
- Link to a block (see §9 below): [[Some Other Note#^block-id]]
- Embed (transclude) an entire note inline: ![[Some Other Note]]
- Embed just one section: ![[Some Other Note#A Heading]]

None of these targets exist yet — Obsidian shows them as **unresolved links** (dotted/red in Graph view). Create the note and the link "resolves" automatically, no path-fixing needed.

## 4. Backlinks

Not written syntax — it's a **panel**. Any note linking to _this_ note (via `[[Obsidian Feature Test]]`) shows up automatically in the Backlinks pane at the bottom of the right sidebar, plus "Linked Mentions" and "Unlinked Mentions" (plain-text mentions of this note's title that aren't yet links).

## 5. Standard markdown links & footnotes

External: [Obsidian Help](https://help.obsidian.md/)

A claim needing a source.[^1] Another claim.[^longnote]

[^1]: Short footnote. [^longnote]: Footnotes can span multiple sentences and even paragraphs if indented properly.

## 6. Callouts (Obsidian-specific admonition blocks)

> [!note] Basic callout Default note-style callout.

> [!tip] Foldable tip Add a `-` or `+` after the type to make it collapsible.

> [!warning]- Collapsed by default This content is hidden until clicked because of the `-`.

> [!question] Custom title works too You can override the title text after the type.

> [!bug] Also supported: `abstract`, `info`, `success`, `question`, `failure`, `danger`, `example`, `quote`, and custom types via CSS snippets.

## 7. Math (MathJax/KaTeX via `$...$` and `$$...$$`)

Inline: the eigenvalue equation $A\mathbf{v} = \lambda \mathbf{v}$ is fundamental.

Block, a "complex" one — Maxwell's equations in differential form:

$$ \begin{aligned} \nabla \cdot \mathbf{E} &= \frac{\rho}{\varepsilon_0} \ \nabla \cdot \mathbf{B} &= 0 \ \nabla \times \mathbf{E} &= -\frac{\partial \mathbf{B}}{\partial t} \ \nabla \times \mathbf{B} &= \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t} \end{aligned} $$

A matrix and a piecewise function, since you're an EE student:

$$ Z(\omega) = R + j\omega L + \frac{1}{j\omega C}, \qquad \mathbf{M} = \begin{bmatrix} 1 & 0 & 0 \ 0 & \cos\theta & -\sin\theta \ 0 & \sin\theta & \cos\theta \end{bmatrix} $$

$$ f(x) = \begin{cases} x^2 & x \geq 0 \ -x^2 & x < 0 \end{cases} $$

## 8. Diagrams (Mermaid, rendered natively)

```mermaid
flowchart TD
    A[Start: Boot fedora-btw] --> B{NVIDIA driver loaded?}
    B -- No --> C[Blacklist nouveau]
    C --> D[dracut --force]
    D --> E[Reboot]
    E --> B
    B -- Yes --> F[SELinux disabled?]
    F -- No --> G[Edit /etc/selinux/config]
    G --> H[grubby update]
    H --> F
    F -- Yes --> I[System ready 🎉]
```

```mermaid
sequenceDiagram
    participant U as User
    participant O as Obsidian
    participant V as Vault (filesystem)
    U->>O: Type [[link]]
    O->>V: Search for matching .md file
    alt Found
        V-->>O: File contents
        O-->>U: Render resolved link
    else Not found
        O-->>U: Render unresolved link (red)
    end
```

```mermaid
classDiagram
    class Note {
      +String title
      +List~String~ tags
      +List~Link~ links
      +render()
    }
    class Vault {
      +List~Note~ notes
      +search()
    }
    Vault "1" --> "*" Note
```

```mermaid
pie title Time spent per subject
    "Circuits" : 30
    "Programming" : 25
    "Chemistry" : 20
    "Engineering Math" : 25
```

## 9. Block references

You can reference a specific paragraph anywhere in the vault by adding an id to it.

This exact sentence has a block ID. ^block-id

Link to it from anywhere with `[[Obsidian Feature Test#^block-id]]`.

## 10. Tables (with alignment)

|Component|Symbol|Unit|Impedance|
|:--|:-:|:--|--:|
|Resistor|R|Ω|$R$|
|Inductor|L|H|$j\omega L$|
|Capacitor|C|F|$\frac{1}{j\omega C}$|

## 11. Task lists (with metadata, Tasks-plugin style syntax)

- [x] Finish MOSFET lab report ✅ 2026-07-15
- [ ] Continue ani-cli-c playback function 📅 2026-07-25 #project/active
- [ ] Set up Dataview queries below
- [ ] Nested task
    - [ ] Sub-task A
    - [x] Sub-task B

## 12. Code blocks with syntax highlighting

```c
#include <stdio.h>
int main(void) {
    printf("hello from ani-cli-c\n");
    return 0;
}
```

Inline code: run `hx ani-cli.c` to edit.

## 13. Highlighting, strikethrough, comments

==This text is highlighted==. ~~This text is struck through.~~

%%This is an Obsidian comment — visible in edit mode only, invisible in reading/preview mode and when published.%%

## 14. Embeds beyond notes

- Embed an image: `![[~/Pictures/Personal/balcony.png]]`
- Resize an embedded image: `![[some-image.png|300]]`
- Embed a PDF page range: `![[some-file.pdf#page=3]]`

## 15. Dataview-style query (requires the Dataview community plugin)

If you install the Dataview plugin, this renders a live table instead of code:

```dataview
TABLE status, created
FROM #test
SORT created DESC
```

## 16. HTML passthrough

Obsidian renders raw HTML too:

<details> <summary>Click to expand (native HTML details/summary)</summary> Hidden content revealed on click — different mechanism than callout folding. </details>

<mark style="background:#ff9999">Custom-colored highlight via inline HTML span/mark</mark>

## 17. Horizontal rule + emoji shortcodes

---

:smile: :warning: :+1: (rendered if your theme supports emoji shortcodes)

---

_End of test file. Try Graph view (Ctrl/Cmd+G) to see this note's links, and toggle Reading/Edit/Source mode to compare rendering._
