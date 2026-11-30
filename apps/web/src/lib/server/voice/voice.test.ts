import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { RESPELL, SPEEDS, clipPath, fingerprint, seedOf, spoken } from './clips.ts';
import { countReady, isLocked, listClips, runKey, sweepUnwanted, readState, runGenerator, takeLock, type ClipMaker } from './generator.ts';
import { buildManifest, SET_ORDER, type VoiceSet } from './manifest.ts';
import { encodeMp3, halveRate } from './mp3.ts';
import { CLIP_DISK_BYTES, DEFAULT_SETTINGS, activeVoice, maxClips, readSettings, shouldGenerate, voiceDir, writeSettings } from './settings.ts';
import { FLAG_LIMIT, readFlagged, setFlagged } from './flagged.ts';
import { gaussian, hasModel, prepareText, readStyle, untar } from './supertonic.ts';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'squirble-voice-'));

describe('voice settings', () => {
	it('start on the Standard voice, with nothing to generate', () => {
		const data = tmp();
		expect(readSettings(data)).toEqual(DEFAULT_SETTINGS);
		expect(activeVoice(readSettings(data), undefined)).toBe('standard');
		expect(shouldGenerate(readSettings(data), undefined)).toBe(false);
		expect(existsSync(voiceDir(data))).toBe(false);
		expect(hasModel(voiceDir(data))).toBe(false);
	});

	it('fall back to the defaults when the file is broken', async () => {
		const data = tmp();
		await mkdir(voiceDir(data), { recursive: true });
		writeFileSync(path.join(voiceDir(data), 'settings.json'), '{ not json');
		expect(readSettings(data)).toEqual(DEFAULT_SETTINGS);
		writeFileSync(path.join(voiceDir(data), 'settings.json'), JSON.stringify({ voice: 'robot', mode: 'turbo', paused: 'yes' }));
		expect(readSettings(data)).toEqual(DEFAULT_SETTINGS);
	});

	it('keep every change when several are written at once', async () => {
		const data = tmp();
		await Promise.all([writeSettings(data, { mode: 'active' }), writeSettings(data, { diskLimit: 5 }), writeSettings(data, { paused: true })]);
		expect(readSettings(data)).toMatchObject({ mode: 'active', diskLimit: 5, paused: true });
	});

	it('keep a disk limit from the offered sizes only', async () => {
		const data = tmp();
		expect(maxClips(await writeSettings(data, { diskLimit: 2 }))).toBe(Math.floor(2e9 / CLIP_DISK_BYTES));
		writeFileSync(path.join(voiceDir(data), 'settings.json'), JSON.stringify({ diskLimit: 3 }));
		expect(readSettings(data).diskLimit).toBeNull();
		expect(maxClips(readSettings(data))).toBeNull();
	});

	it('list words rated unclear, newest first, once each', async () => {
		const dir = voiceDir(tmp());
		expect(readFlagged(dir)).toEqual([]);
		await setFlagged(dir, 'water');
		await setFlagged(dir, 'niche');
		expect(await setFlagged(dir, 'water')).toEqual(['water', 'niche']);
		expect(await setFlagged(dir, 'niche', false)).toEqual(['water']);
		for (let i = 0; i < FLAG_LIMIT + 5; i++) await setFlagged(dir, `w${String.fromCharCode(97 + (i % 26))}${i}`);
		expect(readFlagged(dir)).toHaveLength(FLAG_LIMIT);
		expect(await setFlagged(dir, null)).toEqual([]);
	});

	it('generate only with Supertonic chosen, not paused and no SQUIRBLE_VOICE', async () => {
		const data = tmp();
		const s = await writeSettings(data, { voice: 'supertonic' });
		expect(shouldGenerate(s, undefined)).toBe(true);
		expect(shouldGenerate(s, 'pause')).toBe(false);
		expect(shouldGenerate(s, 'skip')).toBe(false);
		expect(activeVoice(s, 'skip')).toBe('standard');
		expect(shouldGenerate(await writeSettings(data, { paused: true }), undefined)).toBe(false);
		expect(readSettings(data)).toEqual({ voice: 'supertonic', mode: 'low', paused: true, sets: ['course', 'english-200', 'english-1k'], battery: false, diskLimit: null });
	});
});

describe('clip names', () => {
	it('depend on the spoken text and speed, and nothing else', () => {
		expect(fingerprint('water', 'normal')).toBe(fingerprint('water', 'normal'));
		expect(fingerprint('water', 'normal')).not.toBe(fingerprint('water', 'slow'));
		expect(fingerprint('water', 'normal')).not.toBe(fingerprint('waiter', 'normal'));
		expect(fingerprint('water', 'normal')).toMatch(/^[0-9a-f]{32}$/);
		expect(fingerprint('constructor', 'normal')).not.toBe(fingerprint('valueOf', 'normal'));
		// Pinned: changing these remakes every clip on every install. Slow moved to the stretched take (issue 191);
		// 32 kbps replaced the silent 24 kbps clips (issue 248).
		expect(fingerprint('water', 'normal')).toBe('b63ab7ce4a0593720522ecbd53fed8fb');
		expect(fingerprint('water', 'slow')).toBe('f79071ca8b154bc6b1965a1feee3a056');
	});

	it('use respellings for words Supertonic says wrong', () => {
		expect(spoken('niche')).toBe('neesh');
		expect(spoken('receipt')).toBe('reseet');
		expect(spoken('water')).toBe('water');
		for (const word of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) expect(spoken(word)).toBe(word);
		for (const [word, say] of Object.entries(RESPELL)) expect(say).not.toBe(word);
	});

	it('take their seed from the name', () => {
		const fp = fingerprint('water', 'normal');
		expect(seedOf(fp)).toBe(parseInt(fp.slice(0, 8), 16));
	});
});

describe('voice manifest', () => {
	const fake = (id: string) => (id === 'english-200' ? ['the', 'water', 'Water', 'x9'] : id === 'english-1k' ? ['water', 'zygote', "don't"] : []);
	const sets = buildManifest('', fake);

	it('starts with the lesson words, then the lists in making order', () => {
		expect(sets[0]!.id).toBe('course');
		expect(sets.slice(1).map((s) => s.id)).toEqual([...SET_ORDER]);
	});

	it('holds each word once, only speakable lowercase words', () => {
		const all = sets.flatMap((s) => s.words);
		expect(new Set(all).size).toBe(all.length);
		expect(all).not.toContain('x9');
		expect(all).not.toContain('Water');
		expect(sets.find((s) => s.id === 'english-1k')!.words).toEqual(expect.arrayContaining(['zygote', "don't"]));
	});
});

describe('voice generator', () => {
	const sets: VoiceSet[] = [
		{ id: 'course', name: 'Lessons', words: ['one', 'two'] },
		{ id: 'english-200', name: 'English 200', words: ['three'] }
	];
	const fakeMaker = (made: string[]): ClipMaker => async (word, speed) => {
		made.push(`${word}/${speed}`);
		return new TextEncoder().encode(`${word} ${speed}`);
	};

	it('makes every missing clip, normal then slow, and records progress', async () => {
		const dir = tmp();
		const made: string[] = [];
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker(made), keepGoing: () => 'go' })).toBe('done');
		expect(made).toEqual(['one/normal', 'one/slow', 'two/normal', 'two/slow', 'three/normal', 'three/slow']);
		expect(readFileSync(clipPath(dir, fingerprint('two', 'slow')), 'utf8')).toBe('two slow');
		const state = readState(dir)!;
		expect(state).toMatchObject({ running: false, ready: 3, words: 3, left: 0, error: null, complete: true });
		expect(countReady(sets, listClips(dir)).map((s) => s.ready)).toEqual([2, 1]);
	});

	it('stops at the disk limit and says so', async () => {
		const dir = tmp();
		const made: string[] = [];
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker(made), keepGoing: () => 'go', maxClips: 3 })).toBe('full');
		expect(made).toHaveLength(3);
		expect(readState(dir)).toMatchObject({ running: false, full: true, limit: 3 });
		// A higher limit carries on.
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker(made), keepGoing: () => 'go', maxClips: 10 })).toBe('done');
		expect(made).toHaveLength(6);
		expect(readState(dir)).toMatchObject({ full: false });
	});

	it('makes only what is missing', async () => {
		const dir = tmp();
		await runGenerator({ voiceDir: dir, sets, make: fakeMaker([]), keepGoing: () => 'go' });
		const again: string[] = [];
		await runGenerator({ voiceDir: dir, sets, make: fakeMaker(again), keepGoing: () => 'go' });
		expect(again).toEqual([]);
	});

	it('stops when told and carries on where it stopped', async () => {
		const dir = tmp();
		const made: string[] = [];
		let budget = 3;
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker(made), keepGoing: () => (budget-- > 0 ? 'go' : 'stop') })).toBe('stopped');
		expect(made).toHaveLength(3);
		const rest: string[] = [];
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker(rest), keepGoing: () => 'go' })).toBe('done');
		expect(rest).toEqual(['two/slow', 'three/normal', 'three/slow']);
	});

	it('makes the sets in the order given, a shared word once, counted in both', async () => {
		const dir = tmp();
		const made: string[] = [];
		const shared = [
			{ id: 'english-200', name: 'English 200', words: ['three', 'one'] },
			{ id: 'course', name: 'Lessons', words: ['one', 'two'] }
		];
		await runGenerator({ voiceDir: dir, sets: shared, make: fakeMaker(made), keepGoing: () => 'go', key: runKey(['english-200', 'course']) });
		expect(made).toEqual(['three/normal', 'three/slow', 'one/normal', 'one/slow', 'two/normal', 'two/slow']);
		expect(readState(dir)).toMatchObject({ ready: 3, words: 3, key: runKey(['english-200', 'course']), sets: [{ id: 'english-200', ready: 2, words: 2 }, { id: 'course', ready: 2, words: 2 }] });
	});

	it('rests after each clip and waits for the charger', async () => {
		const dir = tmp();
		const made: string[] = [];
		const answers: ('go' | 'battery')[] = ['battery', 'go'];
		const seen: (string | null | undefined)[] = [];
		await runGenerator({
			voiceDir: dir,
			sets: [{ id: 'course', name: 'Lessons', words: ['one'] }],
			make: fakeMaker(made),
			keepGoing: () => answers.shift() ?? 'go',
			waitMs: 5,
			rest: 0.5,
			onProgress: (s) => seen.push(s.waiting)
		});
		expect(made).toEqual(['one/normal', 'one/slow']);
		expect(seen).toContain('battery');
		expect(readState(dir)).toMatchObject({ waiting: null, complete: true });
	});

	it('removes clips no set wants', async () => {
		const dir = tmp();
		await runGenerator({ voiceDir: dir, sets, make: fakeMaker([]), keepGoing: () => 'go' });
		const keep = new Set([fingerprint('one', 'normal'), fingerprint('one', 'slow')]);
		expect(await sweepUnwanted(dir, (fp) => keep.has(fp))).toBe(4);
		expect([...listClips(dir)].sort()).toEqual([...keep].sort());
	});

	it('runs one at a time, and takes over a lock left by a dead process', async () => {
		const dir = tmp();
		expect(await takeLock(dir, process.pid)).toBe(true);
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker([]), keepGoing: () => 'go' })).toBe('done');
		expect(await takeLock(dir, process.ppid)).toBe(true);
		expect(await runGenerator({ voiceDir: dir, sets, make: fakeMaker([]), keepGoing: () => 'go' })).toBe('locked');
		expect(isLocked(dir)).toBe(true);
		writeFileSync(path.join(dir, 'supertonic', 'generator.lock'), '999999');
		expect(isLocked(dir)).toBe(false);
		expect(await takeLock(dir)).toBe(true);
		expect(isLocked(dir)).toBe(false);
	});

	it('clears half-written files left by a crash', async () => {
		const dir = tmp();
		const part = `${clipPath(dir, fingerprint('one', 'normal'))}.123.part`;
		await mkdir(path.dirname(part), { recursive: true });
		writeFileSync(part, 'half');
		await runGenerator({ voiceDir: dir, sets, make: fakeMaker([]), keepGoing: () => 'go' });
		expect(existsSync(part)).toBe(false);
	});

	it('records an engine error and lets go of the lock', async () => {
		const dir = tmp();
		const broken: ClipMaker = async () => {
			throw new Error('engine down');
		};
		await expect(runGenerator({ voiceDir: dir, sets, make: broken, keepGoing: () => 'go' })).rejects.toThrow('engine down');
		expect(readState(dir)?.error).toBe('engine down');
		expect(await takeLock(dir, process.ppid)).toBe(true);
	});
});

describe('Supertonic helpers', () => {
	it('draw the same noise for the same seed', () => {
		expect(gaussian(7, 1000)).toEqual(gaussian(7, 1000));
		expect(gaussian(7, 1000)).not.toEqual(gaussian(8, 1000));
		const g = gaussian(1, 20000);
		const mean = g.reduce((a, b) => a + b, 0) / g.length;
		const sd = Math.sqrt(g.reduce((a, b) => a + (b - mean) ** 2, 0) / g.length);
		expect(Math.abs(mean)).toBeLessThan(0.05);
		expect(Math.abs(sd - 1)).toBeLessThan(0.05);
	});

	it('wrap text the way the model reads it', () => {
		expect(prepareText('water')).toBe('<en>water.</en>');
		expect(prepareText(' hello  there! ')).toBe('<en>hello there!</en>');
	});

	it('read one style row from voice.bin', () => {
		const rows = 2;
		const head = new BigInt64Array([2n, 1n, 2n, 2n, 1n, 1n]);
		const ttl = new Float32Array([1, 2, 3, 4]);
		const dp = new Float32Array([5, 6]);
		const bin = new Uint8Array(48 + (ttl.length + dp.length) * 4);
		bin.set(new Uint8Array(head.buffer), 0);
		bin.set(new Uint8Array(ttl.buffer), 48);
		bin.set(new Uint8Array(dp.buffer), 48 + ttl.length * 4);
		const s = readStyle(bin, 1);
		expect(Array.from(s.ttl.data)).toEqual([3, 4]);
		expect(Array.from(s.dp.data)).toEqual([6]);
		expect(s.ttl.dims).toEqual([1, 1, 2]);
		expect(() => readStyle(bin, rows)).toThrow();
	});

	it('read files out of a tar archive', () => {
		const header = (name: string, size: number) => {
			const h = new Uint8Array(512);
			h.set(new TextEncoder().encode(name), 0);
			h.set(new TextEncoder().encode(size.toString(8).padStart(11, '0')), 124);
			h[156] = '0'.charCodeAt(0);
			return h;
		};
		const body = new TextEncoder().encode('hello');
		const tar = new Uint8Array(512 * 4);
		tar.set(header('model/tts.json', body.length), 0);
		tar.set(body, 512);
		const files = untar(tar);
		expect([...files.keys()]).toEqual(['tts.json']);
		expect(new TextDecoder().decode(files.get('tts.json'))).toBe('hello');
	});
});

describe('MP3 clips', () => {
	it('halve the rate and encode valid MP3 frames', () => {
		const tone = Float32Array.from({ length: 44100 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / 44100));
		const half = halveRate(tone);
		expect(half.length).toBe(22050);
		const mp3 = encodeMp3(half);
		expect(mp3[0]).toBe(0xff);
		expect(mp3[1]! & 0xe0).toBe(0xe0);
		expect(mp3.length).toBeGreaterThan(1000);
		expect(mp3.length).toBeLessThan(6000);
	});

	it('keep 22.05 kHz, so the encoder never resamples the word away', () => {
		const mp3 = encodeMp3(halveRate(Float32Array.from({ length: 44100 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / 44100))));
		// Frame header: MPEG-2 (version bits 10), sample rate index 00 = 22,050 Hz.
		expect((mp3[1]! >> 3) & 0b11).toBe(0b10);
		expect((mp3[2]! >> 2) & 0b11).toBe(0b00);
	});

	it('cover both speeds', () => {
		expect(Object.keys(SPEEDS)).toEqual(['normal', 'slow']);
	});
});
