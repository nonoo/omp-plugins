# omp-plugins

Marketplace of [omp](https://omp.sh) plugins by [nonoo](https://github.com/nonoo).

## Plugins

| Plugin | Description |
| --- | --- |
| [`daily-spend`](plugins/daily-spend) | Show today's model spend in the status line. |

## Install

Add the marketplace, then install a plugin by name. Inside an omp session:

```text
/marketplace add nonoo/omp-plugins
/marketplace install daily-spend@omp-plugins
```

Or from your shell:

```sh
omp plugin marketplace add nonoo/omp-plugins
omp plugin install daily-spend@omp-plugins
```

Restart omp after installing: extensions are loaded at startup.

To install for one project only, add `--scope project` to the install command.

## daily-spend

Sums every model call that started on the current local day across all omp sessions and shows the total in the status line, for example `$1.23 ☀️`.

### Local development

The plugin lives in `plugins/daily-spend`. Link it as a symlink so edits are picked up on restart:

```sh
omp plugin link ./plugins/daily-spend
```

## License

[MIT](LICENSE) © Nonoo
