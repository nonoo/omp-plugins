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

Both plugins publish their entry with `ctx.ui.setStatus(key, text)`. omp shows extension statuses through the `status` status-line segment and/or as status rows under the bar.

To put the entries in the status line bar, use the `custom` preset and include the `status` segment in `~/.omp/agent/config.yml`:

```yaml
statusLine:
  preset: custom
  leftSegments: [pi, model, mode, path, git, status, cost]
  rightSegments: [session_name]
  showHookStatus: false
```

With both plugins installed the `status` segment shows e.g. `12.3K/200K · $1.23 ☀️`, ordered by status key.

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
