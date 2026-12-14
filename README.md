# Nonoo's omp plugins

Marketplace of [omp](https://omp.sh) plugins by [nonoo](https://github.com/nonoo), named `nonoo`.

## Plugins

| Plugin | Description |
| --- | --- |
| [`daily-spend`](plugins/daily-spend) | Show today's model spend in the status line. |
| [`context-usage`](plugins/context-usage) | Show context window usage in the status line. |

## Install

Add the marketplace, then install a plugin by name. Inside an omp session:

```text
/marketplace add nonoo/omp-plugins
/marketplace install daily-spend@nonoo
/marketplace install context-usage@nonoo
```

Or from your shell:

```sh
omp plugin marketplace add nonoo/omp-plugins
omp plugin install daily-spend@nonoo
omp plugin install context-usage@nonoo
```

Restart omp after installing: extensions are loaded at startup.

To install for one project only, add `--scope project` to the install command.

## Show plugin entries in the status line

Both plugins publish their entry with `ctx.ui.setStatus(key, text)`. The `status` status-line segment renders every extension status in the bar, separated by a dot and ordered by key. With both plugins installed it shows e.g. `12.3K/200K · $1.23 ☀️` (`context-usage` then `daily-spend`).

Minimal custom status line with both entries in the bar (`~/.omp/agent/config.yml`):

```yaml
statusLine:
  preset: custom
  leftSegments: [pi, model, mode, path, git, status, cost]
  rightSegments: [session_name]
  showHookStatus: false
```

Full example — the status line config used by this repo's author, with `status` between `pr` and `cost`:

```yaml
statusLine:
  preset: custom
  transparent: false
  compactThinkingLevel: false
  separator: block
  contextLine: off
  showHookStatus: false
  leftSegments:
    - pi
    - vim
    - model
    - mode
    - collab
    - stream
    - path
    - git
    - pr
    - status
    - cost
  rightSegments:
    - session_name
  segmentOptions:
    model:
      showThinkingLevel: true
    path:
      abbreviate: true
      maxLength: 40
      stripWorkPrefix: true
    git:
      showBranch: true
      showStaged: true
      showUnstaged: true
      showUntracked: true
```

Alternatively, show each extension status as its own row below the status line (`showHookStatus` defaults to `true`):

```yaml
statusLine:
  showHookStatus: true
```

If you enable both the `status` segment and `showHookStatus`, the entries appear in the bar and again below it. Pick one. Segment lists apply only when `preset: custom`.

## daily-spend

Sums every model call that started on the current local day across all omp sessions and shows the total in the status line, for example `$1.23 ☀️`.

## context-usage

Shows current context token usage against the context window in the status line, for example `12.3K/200K`, including the compaction threshold when available (`12.3K/100K/200K`).

### Local development

Each plugin lives in its own folder under `plugins/`. Link one as a symlink so edits are picked up on restart:

```sh
omp plugin link ./plugins/daily-spend
omp plugin link ./plugins/context-usage
```

## License

[MIT](LICENSE) © Nonoo
