# Git graph

Branches, commits and merges.

```oak
gitgraph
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

| Line | What it does |
|---|---|
| `commit Message` | a commit on the current branch |
| `branch name` | makes a branch and moves to it |
| `checkout name` | moves to a branch; `switch` also works |
| `merge name` | brings a branch into the current one |
| `cherry-pick id` | copies one commit |

- Attributes of a commit: `id`, `tag` and `kind` (`normal`, `highlight`, `reverse`).
- `merge` takes `id` and `tag`. `cherry-pick` takes `tag`.
- The first branch is `main`. To change it, write `mainBranch "trunk"`.
- `gitgraph down` draws it from top to bottom.
