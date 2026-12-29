const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

function render(record = null) {
  return execFileSync('python3', ['-B', '-c', [
    'import json, sys',
    'from render import render',
    'print(render("fixture", json.load(sys.stdin)))'
  ].join('\n')], {
    cwd: path.resolve(__dirname, '../scripts'),
    input: JSON.stringify(record),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
}

function guardRequest(route) {
  const {protocol, hostname} = new URL(route.request().url());
  if (['http:', 'https:'].includes(protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
    return route.continue();
  }
  return route.abort();
}

function browserTest(name, check) {
  const chrome = process.env.SWARM_TEST_CHROME;
  test(name, {skip: chrome === undefined && 'SWARM_TEST_CHROME is unset'}, async t => {
    const {chromium} = require('playwright');
    const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'swarm-test-'));
    t.after(() => fs.rmSync(home, {recursive: true, force: true}));
    const profile = fs.mkdtempSync(path.join(home, 'profile-'));
    const options = {
      executablePath: chrome,
      headless: true,
      args: ['--use-mock-keychain', '--disable-background-networking', '--no-first-run',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
      env: {HOME: home, TMPDIR: home, CODEX_HOME: home, PATH: process.env.PATH},
      serviceWorkers: 'block'
    };

    fs.accessSync(chrome, fs.constants.X_OK);
    assert.equal(fs.realpathSync(profile), profile);
    assert.equal(path.dirname(profile), home);
    assert.deepEqual(fs.readdirSync(profile), []);
    assert.equal(options.headless, true);
    assert(options.args.includes('--use-mock-keychain'));
    assert(!options.args.some(arg => /^--(user-data-dir|profile-directory|headless|headful)/.test(arg)));

    const context = await chromium.launchPersistentContext(profile, options);
    const errors = [];
    try {
      context.on('weberror', event => errors.push(event.error().message));
      context.setDefaultTimeout(5000);
      await context.route('**/*', guardRequest);
      await context.routeWebSocket(/.*/, socket => socket.close());
      const page = context.pages()[0] || await context.newPage();
      await check({page, context, errors});
    } finally {
      await context.close();
    }
    assert.deepEqual(errors, []);
  });
}

module.exports = {browserTest, render};
