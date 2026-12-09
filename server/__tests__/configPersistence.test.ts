import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  clearHooksAnswer,
  clearHooksEnabled,
  getHooksConsent,
  getHooksEnabled,
  grantHooksConsent,
  parseUserDirectories,
  pruneDeadConfig,
  readConfig,
  recordHooksDecline,
  resetHooksConfig,
  setHooksEnabled,
  writeConfig,
} from '../src/configPersistence.js';

describe('configPersistence', () => {
  let tempHome: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-config-test-'));
    originalHome = process.env.HOME;
    process.env.HOME = tempHome;
  });

  afterEach(() => {
    if (originalHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = originalHome;
    }
    fs.rmSync(tempHome, { recursive: true, force: true });
  });

  describe('hooksConsent / hooksEnabled maps', () => {
    it('defaults to unanswered/enabled when the config file is missing or predates the maps', () => {
      expect(getHooksConsent('claude')).toBe('unanswered');
      expect(getHooksEnabled('claude')).toBe(true);
      writeConfig(readConfig()); // full config on disk...
      const raw = JSON.parse(
        fs.readFileSync(path.join(tempHome, '.pixel-agents', 'config.json'), 'utf-8'),
      );
      delete raw.hooksConsent; // ...from an older shape
      delete raw.hooksEnabled;
      fs.writeFileSync(
        path.join(tempHome, '.pixel-agents', 'config.json'),
        JSON.stringify(raw, null, 2),
      );
      expect(getHooksConsent('claude')).toBe('unanswered');
      expect(getHooksEnabled('claude')).toBe(true);
    });

    it('drops junk values from hand-edited maps instead of crashing or trusting them', () => {
      fs.mkdirSync(path.join(tempHome, '.pixel-agents'), { recursive: true });
      fs.writeFileSync(
        path.join(tempHome, '.pixel-agents', 'config.json'),
        JSON.stringify({
          hooksConsent: { claude: 'GRANTED', other: 'declined', junk: 42 },
          hooksEnabled: { claude: 'yes', other: false },
        }),
      );
      // Only exact values survive; everything else degrades to the default.
      expect(getHooksConsent('claude')).toBe('unanswered');
      expect(getHooksConsent('other')).toBe('declined');
      expect(getHooksConsent('junk')).toBe('unanswered');
      expect(getHooksEnabled('claude')).toBe(true);
      expect(getHooksEnabled('other')).toBe(false);
    });

    it('grantHooksConsent persists per provider and is idempotent', () => {
      grantHooksConsent('claude');
      expect(getHooksConsent('claude')).toBe('granted');
      expect(getHooksConsent('other')).toBe('unanswered');
      grantHooksConsent('claude');
      expect(getHooksConsent('claude')).toBe('granted');
    });

    it('recordHooksDecline writes consent + preference in ONE cycle; clearHooksAnswer undoes both', () => {
      grantHooksConsent('claude');
      recordHooksDecline('claude');
      expect(getHooksConsent('claude')).toBe('declined');
      expect(getHooksEnabled('claude')).toBe(false);
      clearHooksAnswer('claude');
      expect(getHooksConsent('claude')).toBe('unanswered');
      expect(getHooksEnabled('claude')).toBe(true);
      // Both keys are genuinely gone — "never answered" and "answered and
      // reverted" must be indistinguishable on disk.
      const raw = JSON.parse(
        fs.readFileSync(path.join(tempHome, '.pixel-agents', 'config.json'), 'utf-8'),
      );
      expect('claude' in (raw.hooksConsent ?? {})).toBe(false);
      expect('claude' in (raw.hooksEnabled ?? {})).toBe(false);
    });

    // Review finding I1 (sol): never→install(fails)→notNow stranded the ask.
    // Install is an absolute state command, so a grant REPLACING a decline
    // deletes the decline's hooks-off remnant in the same write — a failed
    // install then leaves granted + default-enabled, which a later notNow
    // revert fully takes back (the ask returns).
    it('a grant replacing a decline clears the decline preference remnant', () => {
      recordHooksDecline('claude');
      expect(getHooksEnabled('claude')).toBe(false);
      grantHooksConsent('claude');
      expect(getHooksConsent('claude')).toBe('granted');
      expect(getHooksEnabled('claude')).toBe(true);
      const raw = JSON.parse(
        fs.readFileSync(path.join(tempHome, '.pixel-agents', 'config.json'), 'utf-8'),
      );
      expect('claude' in (raw.hooksEnabled ?? {})).toBe(false);
    });

    // A grant must NOT clobber a Settings toggle-off: the preference delete is
    // scoped to replacing a DECLINE, whose hooks-off was the answer's write.
    it('a repeat grant leaves a toggle-written preference alone', () => {
      grantHooksConsent('claude');
      setHooksEnabled('claude', false); // the Settings toggle, not an answer
      grantHooksConsent('claude'); // idempotent repeat
      expect(getHooksEnabled('claude')).toBe(false);
    });

    it('clearHooksEnabled removes the key so the default (true) applies again', () => {
      setHooksEnabled('claude', false);
      expect(getHooksEnabled('claude')).toBe(false);
      clearHooksEnabled('claude');
      expect(getHooksEnabled('claude')).toBe(true);
      // The key is genuinely gone, not written back as true: "never answered"
      // and "answered and reverted" must be indistinguishable on disk.
      const raw = JSON.parse(
        fs.readFileSync(path.join(tempHome, '.pixel-agents', 'config.json'), 'utf-8'),
      );
      expect('claude' in (raw.hooksEnabled ?? {})).toBe(false);
    });

    it('resetHooksConfig returns all hooks choices to factory state (uninstall → ask again)', () => {
      grantHooksConsent('claude');
      recordHooksDecline('other');
      setHooksEnabled('claude', false); // a persisted "off" must not survive uninstall,
      setHooksEnabled('other', false); // or the next install never prompts
      const cfg = readConfig();
      cfg.vscode.hooksInfoShown = true;
      cfg.standalone.hooksInfoShown = true;
      writeConfig(cfg);

      resetHooksConfig();

      expect(getHooksConsent('claude')).toBe('unanswered');
      expect(getHooksConsent('other')).toBe('unanswered');
      expect(getHooksEnabled('claude')).toBe(true);
      expect(getHooksEnabled('other')).toBe(true);
      const reset = readConfig();
      expect(reset.vscode.hooksInfoShown).toBe(false);
      expect(reset.standalone.hooksInfoShown).toBe(false);
    });
  });

  // ── readConfig / writeConfig round-trip ──────────────────────

  describe('the drawn office leaves config.json once', () => {
    const file = () => path.join(tempHome, '.pixel-agents', 'config.json');
    const write = (cfg: unknown) => {
      fs.mkdirSync(path.dirname(file()), { recursive: true });
      fs.writeFileSync(file(), JSON.stringify(cfg, null, 2));
    };
    // Shaped like a real office's config.json before the cleanup.
    const before = {
      vscode: {
        soundEnabled: true,
        lastSeenVersion: '',
        alwaysShowLabels: true,
        showAreas: false,
        areaMappings: {},
      },
      standalone: {
        soundEnabled: false,
        lastSeenVersion: '1.3',
        alwaysShowLabels: true,
        ghostHeadlessAgents: false,
        watchAllSessions: true,
        hooksInfoShown: true,
        showAreas: true,
        areaMappings: { development: ['Sala de juntas'] },
        bypassPermissions: true,
        showHostDirectories: false,
        backgroundAgents: true,
        spanishTerminal: true,
      },
      externalAssetDirectories: ['C:/sprites'],
      hooksConsent: { claude: 'granted' },
      hooksEnabled: { claude: true },
      directories: [{ name: 'development', path: 'F:/proyectos/development' }],
    };

    it('keeps a copy as it was, then keeps only what the office reads', () => {
      write(before);
      const raw = fs.readFileSync(file(), 'utf-8');

      expect(pruneDeadConfig()).toBe(true);

      expect(fs.readFileSync(file() + '.antes-de-limpiar', 'utf-8')).toBe(raw);
      const after = JSON.parse(fs.readFileSync(file(), 'utf-8')) as Record<
        string,
        Record<string, unknown>
      >;
      expect(after.externalAssetDirectories).toBeUndefined();
      for (const k of [
        'lastSeenVersion',
        'alwaysShowLabels',
        'ghostHeadlessAgents',
        'showAreas',
        'areaMappings',
      ]) {
        expect(after.standalone[k]).toBeUndefined();
        expect(after.vscode[k]).toBeUndefined();
      }
      // What the office still uses is untouched.
      expect(after.standalone).toMatchObject({
        soundEnabled: false,
        watchAllSessions: true,
        bypassPermissions: true,
        spanishTerminal: true,
      });
      expect(after.hooksConsent).toEqual({ claude: 'granted' });
      expect(after.directories).toEqual(before.directories);
    });

    it('does nothing to a clean file, and never overwrites the first copy', () => {
      write(before);
      pruneDeadConfig();
      const firstCopy = fs.readFileSync(file() + '.antes-de-limpiar', 'utf-8');
      const clean = fs.readFileSync(file(), 'utf-8');

      expect(pruneDeadConfig()).toBe(false);
      expect(fs.readFileSync(file(), 'utf-8')).toBe(clean);

      // An older office wrote a dead key again: pruned, first copy kept.
      write({ ...JSON.parse(clean), externalAssetDirectories: [] });
      expect(pruneDeadConfig()).toBe(true);
      expect(fs.readFileSync(file() + '.antes-de-limpiar', 'utf-8')).toBe(firstCopy);
    });

    it('leaves a missing or unreadable file alone', () => {
      expect(pruneDeadConfig()).toBe(false);
      fs.mkdirSync(path.dirname(file()), { recursive: true });
      fs.writeFileSync(file(), '{ roto');
      expect(pruneDeadConfig()).toBe(false);
      expect(fs.readFileSync(file(), 'utf-8')).toBe('{ roto');
    });
  });

  describe('readConfig + writeConfig round-trip', () => {
    it('defaults bypassPermissions off and coerces a non-boolean back to it', () => {
      expect(readConfig().standalone.bypassPermissions).toBe(false);

      const configDir = path.join(tempHome, '.pixel-agents');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(
        path.join(configDir, 'config.json'),
        JSON.stringify({
          vscode: { bypassPermissions: 'sure' },
          standalone: { bypassPermissions: true },
        }),
        'utf-8',
      );

      const cfg = readConfig();
      expect(cfg.vscode.bypassPermissions).toBe(false);
      expect(cfg.standalone.bypassPermissions).toBe(true);
    });

    it('defaults the Directory tier to an empty list', () => {
      const cfg = readConfig();
      expect(cfg.directories).toEqual([]);
    });

    it('round-trips user-defined Directories (shared, not per-namespace)', () => {
      const cfg = readConfig();
      cfg.directories = [
        { name: 'Frontend', path: '/tmp/frontend' },
        { name: 'Backend', path: '/tmp/backend' },
      ];
      writeConfig(cfg);

      const reloaded = readConfig();
      expect(reloaded.directories).toEqual([
        { name: 'Frontend', path: '/tmp/frontend' },
        { name: 'Backend', path: '/tmp/backend' },
      ]);
    });

    it('coerces a hand-edited config.json with malformed Directory entries', () => {
      const configDir = path.join(tempHome, '.pixel-agents');
      fs.mkdirSync(configDir, { recursive: true });
      fs.writeFileSync(
        path.join(configDir, 'config.json'),
        JSON.stringify({
          directories: [
            { name: 'Good', path: '/tmp/good' },
            { name: 'Nameless' },
            { path: '/tmp/pathless-name-missing' },
            { name: 42, path: '/tmp/bad-name' },
            'not-an-object',
            null,
          ],
        }),
        'utf-8',
      );

      const cfg = readConfig();
      expect(cfg.directories).toEqual([{ name: 'Good', path: '/tmp/good' }]);
    });

    it('parseUserDirectories drops anything that is not a named path', () => {
      expect(parseUserDirectories(null)).toEqual([]);
      expect(parseUserDirectories({ name: 'x', path: '/tmp' })).toEqual([]);
      expect(parseUserDirectories([{ name: 'x', path: '' }])).toEqual([]);
      expect(parseUserDirectories([{ name: 'x', path: '/tmp' }])).toEqual([
        { name: 'x', path: '/tmp' },
      ]);
    });
  });
});
