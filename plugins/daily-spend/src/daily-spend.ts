import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { open, readdir, stat } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";

const STATUS_KEY = "daily-spend";
const MAX_SCAN_ATTEMPTS = 3;

type FileState = {
	dev: number;
	ino: number;
	size: number;
	mtimeMs: number;
	offset: number;
	total: number;
};

type ScanState = {
	dayKey: string;
	start: number;
	end: number;
	rootsKey: string;
	files: Map<string, FileState>;
	seen: Set<string>;
	total: number;
};

let scanState: ScanState | undefined;
let scanQueue: Promise<unknown> = Promise.resolve();

function dayBounds(nowMs: number): { key: string; start: number; end: number } {
	const startDate = new Date(nowMs);
	startDate.setHours(0, 0, 0, 0);
	const endDate = new Date(startDate);
	endDate.setDate(endDate.getDate() + 1);
	return {
		key: `${startDate.getFullYear()}-${startDate.getMonth()}-${startDate.getDate()}`,
		start: startDate.getTime(),
		end: endDate.getTime(),
	};
}

/**
 * Deduplicate nested roots. A custom session directory below the default
 * sessions root is already covered by the parent.
 */
function normalizeRoots(roots: readonly string[]): string[] {
	const sorted = [...new Set(roots.map(root => resolve(root)))].sort((a, b) => a.length - b.length);
	const kept: string[] = [];
	for (const root of sorted) {
		if (!kept.some(parent => root === parent || root.startsWith(parent + sep))) kept.push(root);
	}
	return kept.sort();
}

function resetFiles(scan: ScanState): void {
	scan.files.clear();
	scan.seen.clear();
	scan.total = 0;
}

async function discoverFiles(root: string, out: Set<string>): Promise<void> {
	let entries;
	try {
		entries = await readdir(root, { withFileTypes: true });
	} catch {
		return;
	}
	for (const entry of entries) {
		if (entry.name === "blobs") continue;
		const path = join(root, entry.name);
		if (entry.isDirectory()) {
			await discoverFiles(path, out);
		} else if (entry.isFile() && entry.name.endsWith(".jsonl") && entry.name !== "changes.jsonl") {
			out.add(path);
		}
	}
}

function lineTimestamp(entry: Record<string, unknown>): number {
	const message = entry.message as Record<string, unknown> | undefined;
	const raw = entry.timestamp ?? message?.timestamp;
	if (typeof raw === "number") return raw;
	if (typeof raw === "string") {
		const parsed = Date.parse(raw);
		if (Number.isFinite(parsed)) return parsed;
		const numeric = Number(raw);
		if (Number.isFinite(numeric)) return numeric;
	}
	return Number.NaN;
}

function processLine(line: string, fallbackId: string, scan: ScanState, file: FileState): boolean {
	if (!line.includes('"usage"')) return true;
	let entry: Record<string, unknown>;
	try {
		entry = JSON.parse(line) as Record<string, unknown>;
	} catch {
		return false;
	}
	const message = entry.message as Record<string, unknown> | undefined;
	const usage = (entry.usage ?? message?.usage) as { cost?: { total?: unknown } } | undefined;
	const cost = usage?.cost?.total;
	if (typeof cost !== "number" || !Number.isFinite(cost) || cost <= 0) return true;
	const timestamp = lineTimestamp(entry);
	if (!(timestamp >= scan.start && timestamp < scan.end)) return true;
	const id =
		typeof entry.id === "string" && entry.id.length > 0
			? `${String(entry.type ?? "")}:${entry.id}`
			: fallbackId;
	if (scan.seen.has(id)) return true;
	scan.seen.add(id);
	file.total += cost;
	return true;
}

async function parseAppend(
	path: string,
	from: number,
	to: number,
	scan: ScanState,
	file: FileState,
): Promise<{ next: number; invalid: boolean }> {
	const length = to - from;
	if (length <= 0) return { next: from, invalid: false };

	let buffer: Buffer;
	try {
		const handle = await open(path, "r");
		try {
			buffer = Buffer.allocUnsafe(length);
			let read = 0;
			while (read < length) {
				const { bytesRead } = await handle.read(buffer, read, length - read, from + read);
				if (bytesRead === 0) break;
				read += bytesRead;
			}
			if (read !== length) return { next: from, invalid: true };
		} finally {
			await handle.close();
		}
	} catch {
		return { next: from, invalid: true };
	}

	const text = buffer.toString("utf8");
	let pos = 0;
	let lineStart = from;
	while (true) {
		const newline = text.indexOf("\n", pos);
		if (newline < 0) break;
		const line = text.slice(pos, newline);
		if (!processLine(line, `${path}:${lineStart}`, scan, file)) {
			return { next: from, invalid: true };
		}
		lineStart += Buffer.byteLength(line, "utf8") + 1;
		pos = newline + 1;
	}
	return { next: lineStart, invalid: false };
}

async function updateFile(scan: ScanState, path: string): Promise<"ok" | "invalid"> {
	let info;
	try {
		info = await stat(path);
	} catch {
		return "invalid";
	}

	const file = scan.files.get(path);
	if (!file) {
		if (info.mtimeMs < scan.start) return "ok";
		const next: FileState = {
			dev: info.dev,
			ino: info.ino,
			size: info.size,
			mtimeMs: info.mtimeMs,
			offset: 0,
			total: 0,
		};
		const parsed = await parseAppend(path, 0, info.size, scan, next);
		if (parsed.invalid) return "invalid";
		next.offset = parsed.next;
		scan.files.set(path, next);
		return "ok";
	}

	if (file.dev !== info.dev || file.ino !== info.ino || info.size < file.offset) return "invalid";
	if (info.size === file.size && file.offset === info.size) {
		file.mtimeMs = info.mtimeMs;
		return "ok";
	}

	const parsed = await parseAppend(path, file.offset, info.size, scan, file);
	if (parsed.invalid) return "invalid";
	file.offset = parsed.next;
	file.size = info.size;
	file.mtimeMs = info.mtimeMs;
	return "ok";
}

function sumFiles(scan: ScanState): number {
	let total = 0;
	for (const file of scan.files.values()) total += file.total;
	scan.total = total;
	return total;
}

async function scanInner(roots: readonly string[], nowMs: number): Promise<number> {
	const bounds = dayBounds(nowMs);
	const normalized = normalizeRoots(roots);
	const rootsKey = normalized.join("\0");
	if (!scanState || scanState.dayKey !== bounds.key || scanState.rootsKey !== rootsKey) {
		scanState = {
			dayKey: bounds.key,
			start: bounds.start,
			end: bounds.end,
			rootsKey,
			files: new Map(),
			seen: new Set(),
			total: 0,
		};
	} else {
		scanState.start = bounds.start;
		scanState.end = bounds.end;
	}
	const scan = scanState;

	for (let attempt = 0; attempt < MAX_SCAN_ATTEMPTS; attempt++) {
		const discovered = new Set<string>();
		for (const root of normalized) await discoverFiles(root, discovered);
		for (const path of scan.files.keys()) {
			if (!discovered.has(path)) {
				resetFiles(scan);
				break;
			}
		}

		let invalid = false;
		for (const path of discovered) {
			if ((await updateFile(scan, path)) === "invalid") {
				invalid = true;
				break;
			}
		}
		if (!invalid) return sumFiles(scan);
		resetFiles(scan);
	}
	return sumFiles(scan);
}

/** Sum every model call that started on the local day containing `nowMs`, across all sessions below the given roots. */
function scanDailySpend(roots: readonly string[], nowMs = Date.now()): Promise<number> {
	const run = () => scanInner(roots, nowMs);
	const next = scanQueue.then(run, run);
	scanQueue = next.then(
		() => undefined,
		() => undefined,
	);
	return next;
}

function formatDailySpend(total: number): string {
	if (!Number.isFinite(total) || total <= 0) return "$0.00 ☀️";
	if (total < 0.01) return "<$0.01 ☀️";
	return `$${total.toFixed(2)} ☀️`;
}

function addSessionRoot(roots: Set<string>, dir: string | undefined): void {
	if (!dir) return;
	const parent = dirname(dir);
	roots.add(basename(parent) === "sessions" ? parent : dir);
}

function rootsFor(ctx: ExtensionContext): string[] {
	const roots = new Set<string>();
	addSessionRoot(roots, ctx.sessionManager.getSessionDir());
	const file = ctx.sessionManager.getSessionFile();
	if (file) addSessionRoot(roots, dirname(file));
	if (process.env.PI_SESSION_FILE) addSessionRoot(roots, dirname(process.env.PI_SESSION_FILE));
	if (process.env.PI_CODING_AGENT_DIR) addSessionRoot(roots, join(process.env.PI_CODING_AGENT_DIR, "sessions"));
	const manager = ctx.sessionManager as unknown as {
		getSessionStorageDirs?: () => readonly string[];
	};
	for (const dir of manager.getSessionStorageDirs?.() ?? []) roots.add(dir);
	return normalizeRoots([...roots]);
}

export default function (pi: ExtensionAPI) {
	const COALESCE_MS = 100;
	let lastStatus: string | undefined;
	let generation = 0;
	let pending: ExtensionContext | undefined;
	let scanTimer: ReturnType<typeof setTimeout> | undefined;
	let scanning = false;

	const scanAndRender = async (ctx: ExtensionContext, current: number) => {
		let total: number;
		try {
			total = await scanDailySpend(rootsFor(ctx));
		} catch {
			return;
		}
		if (current !== generation) return;
		const colored = ctx.ui.theme.fg("statusLineCost", ctx.ui.theme.style("strong", formatDailySpend(total)));
		if (colored === lastStatus) return;
		lastStatus = colored;
		ctx.ui.setStatus(STATUS_KEY, colored);
	};

	// Events arrive in bursts; one delayed scan covers all of them.
	const schedule = () => {
		if (scanning || scanTimer) return;
		scanTimer = setTimeout(() => {
			scanTimer = undefined;
			const ctx = pending;
			pending = undefined;
			if (!ctx) return;
			scanning = true;
			void scanAndRender(ctx, generation).finally(() => {
				scanning = false;
				if (pending) schedule();
			});
		}, COALESCE_MS);
	};

	const update = (ctx: ExtensionContext) => {
		if (ctx.agent.kind !== "main") return;
		generation++;
		pending = ctx;
		schedule();
	};

	const reset = () => {
		generation++;
		pending = undefined;
		if (scanTimer) {
			clearTimeout(scanTimer);
			scanTimer = undefined;
		}
		lastStatus = undefined;
	};

	for (const event of [
		"session_start",
		"session_switch",
		"session_clear",
		"message_end",
		"tool_execution_end",
		"turn_end",
		"agent_end",
		"session_compact",
		"auto_compaction_end",
	] as const) {
		pi.on(event, (_event, ctx) => {
			if (event === "session_start" || event === "session_switch" || event === "session_clear") reset();
			void update(ctx);
		});
	}

	pi.on("session_shutdown", () => reset());
}
