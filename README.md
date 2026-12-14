# omp-plugins

Marketplace of [omp](https://omp.sh) plugins by [nonoo](https://github.com/nonoo).

## Plugins

| Plugin | Description |
| --- | --- |
| [`daily-spend`](plugins/daily-spend) | Show today's model spend in the status line. |
| [`context-usage`](plugins/context-usage) | Show context window usage in the status line. |

## Install

Add the marketplace, then install a plugin by name. Inside an omp session:

```text
/marketplace add nonoo/omp-plugins
/marketplace install daily-spend@omp-plugins
/marketplace install context-usage@omp-plugins
```

Or from your shell:

```sh
omp plugin marketplace add nonoo/omp-plugins
omp plugin install daily-spend@omp-plugins
omp plugin install context-usage@omp-plugins
```

Restart omp after installing: extensions are loaded at startup.

To install for one project only, add `--scope project` to the install command.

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
