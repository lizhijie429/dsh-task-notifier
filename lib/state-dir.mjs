/**
 * Install-independent location for the plugin's mutable user state.
 *
 * An npm-installed bundle lives inside the profile's `node_modules`, and the
 * package manager replaces that directory on every update. Settings saved by
 * the graphical page and the debug log must therefore live outside the
 * package: `$DSH_HOME/task-notifier`, which resolves to `~/.dsh/task-notifier`
 * by default, exactly like the rest of DSH's per-user data.
 *
 * The plugin intentionally does not import `@deepseek-ai/dsh-home-paths`: it is
 * published to npm as a zero-dependency package, so the two documented rules
 * (`$DSH_HOME` wins over `~/.dsh`; a blank override counts as unset) are
 * mirrored here in a few lines instead.
 *
 * @module dsh-task-notifier/state-dir
 */

import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/** Directory this plugin owns under the DeepSeek Harness home. */
export const STATE_DIR_NAME = 'task-notifier'

/**
 * Expand the `~` prefixes DSH accepts for a configured home.
 * @param {string} value
 * @returns {string}
 */
function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return join(homedir(), value.slice(2))
  return value
}

/**
 * Resolve the directory that holds the settings sidecar and the debug log.
 *
 * Precedence mirrors DSH: `$DSH_HOME` (non-blank) wins, then `~/.dsh`. The
 * result is absolute, so nothing resolves against the Host process's working
 * directory.
 *
 * @param {Record<string, string | undefined>} [env] - environment to read.
 * @returns {string} absolute state directory (not created here).
 */
export function resolveStateDir(env = process.env) {
  const configured = typeof env?.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  const home = configured !== '' ? resolve(expandHome(configured)) : join(homedir(), '.dsh')
  return join(home, STATE_DIR_NAME)
}
