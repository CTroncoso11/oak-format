# Branches (gitgraph)

Branches, commits and merges. Use it to explain how a team works with Git, or what happened to a release.

- [A first git graph](#a-first-git-graph)
- [Lines of a graph](#lines-of-a-graph)
- [Kinds of commit](#kinds-of-commit)
- [Top to bottom](#top-to-bottom)
- [Traps](#traps)

## A first git graph

```oak
gitgraph format 4
commit First version [tag: v1.0]
branch old
checkout main
branch login
commit Login page
commit Remember me [highlight]
checkout main
commit Fix the prices [id: fix]
merge login [tag: v1.1]
checkout old
cherry-pick fix
commit Undo the banner [reverse]
```

![A main branch, a login branch that is merged and an old branch with a cherry-pick](../../images/en/type-gitgraph.svg)

## Lines of a graph

| Line | What it does |
|---|---|
| `commit Message` | a commit on the current branch; the message is optional |
| `branch name` | makes a branch and moves to it |
| `checkout name` | moves to a branch; `switch` also works |
| `merge name` | brings a branch into the current one |
| `cherry-pick id` | copies one commit |
| `mainBranch "trunk"` | changes the name of the first branch, which is `main` |

## Kinds of commit

Each commit can have an `id`, a `tag` and a `kind`.

```oak
gitgraph format 4
mainBranch "trunk"
commit Start [id: a1, tag: v1.0]
commit Normal [kind: normal]
commit Highlight [kind: highlight]
commit Reverse [kind: reverse]
branch release
commit Fix [id: f1]
checkout trunk
branch feature
commit New page
checkout trunk
merge feature [id: m1, tag: v1.1]
cherry-pick f1 [tag: hotfix]
```

![The three kinds of commit, a tag, a merge and a cherry-pick on a branch named trunk](../../images/en/type-gitgraph-kinds.svg)

| Attribute | Where | What you see |
|---|---|---|
| `id` | `commit`, `merge` | the id below the commit; `cherry-pick` uses it |
| `tag` | `commit`, `merge`, `cherry-pick` | a label above the commit |
| `kind: normal` | `commit` | a round point (the default) |
| `kind: highlight` | `commit` | a square |
| `kind: reverse` | `commit` | a circle with a cross, for a commit that undoes another |

A word alone is also good: `commit Undo [reverse]`.

## Top to bottom

`gitgraph down` draws the history from top to bottom.

```oak
gitgraph down format 4
commit First [tag: v1.0]
branch login
commit Login page
commit
checkout main
commit Prices
merge login [tag: v1.1]
```

![A vertical history with two branches and a commit without a message](../../images/en/type-gitgraph-down.svg)

A commit without a message shows a short code in its place.

## Traps

- `checkout` needs a branch that exists, and `cherry-pick` needs an `id` that exists.
- A branch cannot be merged into itself.

```oak invalid
gitgraph format 4
commit First
branch login
merge login
```

```text
4:7 gitgraph: cannot merge "login" into itself.
```
