import { error, json } from '@sveltejs/kit';
import { DATA_DIR } from '#lib/server/config.ts';
import { warmVoice } from '#lib/server/voice.ts';
import { nudgeVoiceGenerator } from '#lib/server/voice/background.ts';
import { checkClips } from '#lib/server/voice/health.ts';
import { isLocalRequest } from '#lib/server/voice/local.ts';
import { buildManifest, findListsDir, isKnownSet, loadCatalog } from '#lib/server/voice/manifest.ts';
import { DISK_LIMITS, MAX_SETS, activeVoice, readSettings, voiceDir, writeSettings, type DiskLimit } from '#lib/server/voice/settings.ts';
import { setFlagged } from '#lib/server/voice/flagged.ts';
import { isSpeakable } from '#lib/voice/clip.ts';
import { forgetCounts, voiceBrief, voiceStatus } from '#lib/server/voice/status.ts';
import { voiceVersion } from '#lib/server/voice/version.ts';
import type { VoiceAction, VoiceRemote, VoiceVersion } from '#lib/voice/status.ts';
import type { RequestHandler } from './$types';

const VOICE_DIR = voiceDir(DATA_DIR);
const SET_ID = /^[a-z0-9-]{1,40}$/;

/** Voice status: `?version` for the clip addresses (anyone; it also loads the model), the details for the machine running the copy, only the voice in use for anyone else. */
export const GET: RequestHandler = async (event) => {
	const headers = { 'Cache-Control': 'no-store' };
	if (event.url.searchParams.has('version')) {
		const voice = activeVoice(readSettings(DATA_DIR));
		// A player is starting: load Standard now (Supertonic falls back to it for words not made yet).
		warmVoice();
		return json({ voice, version: voiceVersion(voice) } satisfies VoiceVersion, { headers });
	}
	if (!isLocalRequest(event)) return json({ local: false, voice: activeVoice(readSettings(DATA_DIR)) } satisfies VoiceRemote, { headers });
	if (event.url.searchParams.has('brief')) return json({ local: true, brief: voiceBrief(DATA_DIR) }, { headers });
	return json(await voiceStatus(DATA_DIR), { headers });
};

function parse(body: unknown): VoiceAction | null {
	if (!body || typeof body !== 'object') return null;
	const b = body as Record<string, unknown>;
	switch (b.action) {
		case 'use':
			return b.voice === 'standard' || b.voice === 'supertonic' ? { action: 'use', voice: b.voice } : null;
		case 'pause':
		case 'resume':
			return { action: b.action };
		case 'mode':
			return b.mode === 'low' || b.mode === 'active' ? { action: 'mode', mode: b.mode } : null;
		case 'set':
			return typeof b.set === 'string' && SET_ID.test(b.set) && typeof b.on === 'boolean' ? { action: 'set', set: b.set, on: b.on } : null;
		case 'next':
			return typeof b.set === 'string' && SET_ID.test(b.set) ? { action: 'next', set: b.set } : null;
		case 'battery':
			return typeof b.on === 'boolean' ? { action: 'battery', on: b.on } : null;
		case 'check':
			return b.set === undefined || (typeof b.set === 'string' && SET_ID.test(b.set)) ? { action: 'check', set: b.set as string | undefined } : null;
		case 'limit':
			return b.gb === null || DISK_LIMITS.includes(b.gb as DiskLimit) ? { action: 'limit', gb: b.gb as number | null } : null;
		case 'flag':
			return typeof b.word === 'string' && isSpeakable(b.word) && typeof b.on === 'boolean' ? { action: 'flag', word: b.word, on: b.on } : null;
		case 'unflag-all':
			return { action: 'unflag-all' };
		default:
			return null;
	}
}

/** Changes the voice settings or runs the health check. JSON only, same origin, from the machine running the copy. */
export const POST: RequestHandler = async (event) => {
	const { request, url } = event;
	if (!isLocalRequest(event)) error(403, 'Voice settings can be changed only on the computer running this copy of squirble.');
	const origin = request.headers.get('origin');
	if ((origin && origin !== url.origin) || !request.headers.get('content-type')?.startsWith('application/json')) error(403, 'Not allowed.');
	const action = parse(await request.json().catch(() => null));
	if (!action) error(400, 'Unknown voice action.');

	const listsDir = findListsDir();
	let report;
	switch (action.action) {
		case 'use':
			// Switching back keeps every clip; the generator stops after the current word.
			await writeSettings(DATA_DIR, action.voice === 'supertonic' ? { voice: 'supertonic', paused: false } : { voice: 'standard' });
			break;
		case 'pause':
		case 'resume':
			await writeSettings(DATA_DIR, { paused: action.action === 'pause' });
			break;
		case 'mode':
			await writeSettings(DATA_DIR, { mode: action.mode });
			break;
		case 'set':
		case 'next': {
			if (!isKnownSet(action.set, loadCatalog(listsDir))) error(400, 'Unknown set.');
			const rest = readSettings(DATA_DIR).sets.filter((id) => id !== action.set);
			// Switched on: made after the others. Made next: first in line, switched on if it was not.
			const sets = action.action === 'next' ? [action.set, ...rest] : action.on ? [...rest, action.set] : rest;
			await writeSettings(DATA_DIR, { sets: sets.slice(0, MAX_SETS) });
			break;
		}
		case 'battery':
			await writeSettings(DATA_DIR, { battery: action.on });
			break;
		case 'limit':
			await writeSettings(DATA_DIR, { diskLimit: action.gb as DiskLimit | null });
			break;
		case 'flag':
			await setFlagged(VOICE_DIR, action.word.trim().toLowerCase(), action.on);
			break;
		case 'unflag-all':
			await setFlagged(VOICE_DIR, null);
			break;
		case 'check': {
			const manifest = buildManifest(listsDir);
			const only = action.set ? loadCatalog(listsDir).find((s) => s.id === action.set) : undefined;
			if (action.set && !only) error(400, 'Unknown set.');
			report = await checkClips(VOICE_DIR, manifest, only);
			forgetCounts();
			break;
		}
	}
	nudgeVoiceGenerator();
	return json({ status: await voiceStatus(DATA_DIR), report }, { headers: { 'Cache-Control': 'no-store' } });
};
