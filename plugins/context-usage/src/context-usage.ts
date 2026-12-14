import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";

const STATUS_KEY = "context-usage";

function oneDecimal(value: number): string {
	const text = value.toFixed(1);
	return text.endsWith(".0") ? text.slice(0, -2) : text;
}

function formatTokens(count: number): string {
	const n = Number.isFinite(count) && count > 0 ? count : 0;
	if (n < 1_000) return String(Math.round(n));
	if (n < 999_500) {
		const k = n / 1_000;
		return k < 10 ? `${oneDecimal(k)}K` : `${Math.round(k)}K`;
	}
	if (n < 999_500_000) {
		const m = n / 1_000_000;
		return m < 10 ? `${oneDecimal(m)}M` : `${Math.round(m)}M`;
	}
	const b = n / 1_000_000_000;
	return b < 10 ? `${oneDecimal(b)}B` : `${Math.round(b)}B`;
}

type SessionState = {
	last: string | undefined;
	generation: number;
};

export default function (pi: ExtensionAPI) {
	const sessions = new Map<string, SessionState>();

	const stateFor = (ctx: ExtensionContext): SessionState => {
		const id = ctx.sessionManager.getSessionId();
		let state = sessions.get(id);
		if (!state) {
			state = { last: undefined, generation: 0 };
			sessions.set(id, state);
		}
		return state;
	};

	const update = async (ctx: ExtensionContext) => {
		if (ctx.agent.kind !== "main") return;
		const state = stateFor(ctx);
		const generation = ++state.generation;
		const breakdown = await ctx.getContextBreakdown();
		if (generation !== state.generation) return;
		const usage = ctx.getContextUsage();
		if (!usage) return;
		const used = formatTokens(usage.tokens);
		const threshold = breakdown?.thresholdTokens;
		const thresholdPart = typeof threshold === "number" && threshold > 0 ? `/${formatTokens(threshold)}` : "";
		const window = usage.contextWindow > 0 ? formatTokens(usage.contextWindow) : "?";
		const colored = ctx.ui.theme.fg(
			"statusLineContext",
			`${ctx.ui.theme.style("strong", used)}${thresholdPart}/${window}`,
		);
		if (colored === state.last) return;
		state.last = colored;
		ctx.ui.setStatus(STATUS_KEY, colored);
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
		"mode_changed",
		"before_provider_request",
	] as const) {
		pi.on(event, (_event, ctx) => update(ctx));
	}

	pi.on("session_shutdown", (_event, ctx) => {
		const id = ctx.sessionManager.getSessionId();
		const state = sessions.get(id);
		if (state) state.generation++;
		sessions.delete(id);
	});
}
