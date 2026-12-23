# Markdown is beautiful

Union reads plain Markdown files and draws them as pages. This note is one file you can open in any editor. Switch between Reading, Writing and Source preview with `Ctrl+E`; the current view is named in the status bar.

## Text

A paragraph can be *italic*, **bold**, ==highlighted==, ~~struck through~~ or `inline code`. A line can stand on its own, and a hard break follows two spaces.  
A link goes to [a file](https://example.com) or another note: [[Guide]]. A word can carry a footnote[^beauty].

> [!tip] A callout holds a thought worth keeping
> Callouts can be notes, tips, info, warnings, questions or quotes. A folded one opens when you click its title.

> [!info]- Folded callout
> The body stays out of the way until you want it.

## Structure

- Lists nest as far as you like.
  - A child line sits under its parent.
- Tasks keep their state in the file:
  - [x] Write a note
  - [ ] Read it again later

1. First, write.
2. Then, link.
3. Finally, find it again with search.

| Feature | Written as | Shown as |
| --- | --- | --- |
| Emphasis | `**bold**` | **bold** |
| Highlight | `==mark==` | ==mark== |
| Code | `` `code` `` | `code` |

---

## Code

```ts
const note = { title: "Markdown is beautiful", tags: ["writing"] }
console.log(note.title)
```

```json
{ "plain": "text", "owned": "by you" }
```

## Math

Inline math sits in a sentence: $E = mc^2$. A display equation gets its own block:

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$

## Diagrams

```mermaid
flowchart LR
  A[Plain Markdown] --> B[Union]
  B --> C[Pages]
  B --> D[Any other editor]
```

## Properties and links

Three lines at the top of a file give it properties, and a `#tag` in the text makes it findable. What a file is comes from its `type`, not its folder. `[[Guide]]` links to [[Guide]], and `[[Union]]` links to [[Union]].

[^beauty]: The point is that the file stays yours, even when the app draws it beautifully.
