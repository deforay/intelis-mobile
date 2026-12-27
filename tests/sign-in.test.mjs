// Runs the sign-in against a small server that answers as InteLIS does.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { checkEntry, cleanUrl, isOlder, signIn, SignInError } from '../src/session/sign-in.ts';
import { ServerError } from '../src/server/client.ts';
import { TabletBlocked } from '../src/session/blocked.ts';

const device = { appVersion: '3.0.0', deviceId: 'tablet-1', osVersion: '16' };
const signedIn = {
  status: 1,
  data: {
    user: { user_id: 'u1', user_name: 'Test User', role_name: 'Lab', testing_user: 'yes' },
    access: { privileges: ['p'] }, api_token: 'token-1', form: 1, appMenuName: 'InteLIS',
  },
};
let pages, asked, server, url;
before(async () => {
  server = http.createServer((request, response) => {
    let body = '';
    request.on('data', part => { body += part; }).on('end', () => {
      asked.push({ path: request.url, headers: request.headers, body: body && JSON.parse(body) });
      const [status, answer] = pages[request.url] ?? [404, '<h1>Not Found</h1>'];
      response.writeHead(status).end(typeof answer === 'string' ? answer : JSON.stringify(answer));
    });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  asked = [];
  pages = { '/api/v1.1/health': [200, { status: 'ok' }], '/api/v1.1/user/login.php': [200, signedIn] };
});
const enter = () => signIn({ url, userName: ' test ', password: ' secret ' }, device);
const refused = pattern => error => error instanceof SignInError && pattern.test(error.message);

test('a sign-in gives the session, and sends the password as typed', async () => {
  const session = await enter();
  assert.deepEqual(session, {
    url, token: 'token-1', userId: 'u1', userName: 'Test User', roleName: 'Lab', isLabUser: true, form: 1,
    menuName: 'InteLIS', privileges: ['p'],
  });
  const login = asked.at(-1);
  assert.deepEqual(login.body, { userName: 'test', password: ' secret ', appVersion: '3.0.0' });
  assert.equal(login.headers.appversion, '3.0.0');
  assert.equal(login.headers.deviceid, 'tablet-1');
});

test('an older server without a health page is asked for its version', async () => {
  delete pages['/api/v1.1/health'];
  pages['/api/v1.1/version.php'] = [200, { version: '5.2.9' }];
  assert.equal((await enter()).token, 'token-1');
});

test('a website that is not InteLIS never gets the password', async () => {
  pages = { '/api/v1.1/health': [200, '<html></html>'] };
  await assert.rejects(enter(), refused(/not an InteLIS server/));
  assert.equal(asked.some(call => call.path.includes('login')), false);
});

test('the message of a refused sign-in is shown as sent', async () => {
  pages['/api/v1.1/user/login.php'] = [200, { status: 2, message: 'Too many failed login attempts.', transactionId: 'X1' }];
  await assert.rejects(enter(), refused(/^Too many failed login attempts\.$/));
  pages['/api/v1.1/user/login.php'] = [200, { status: 'failed', message: 'Not processed.', transactionId: 'X1' }];
  await assert.rejects(enter(), refused(/^Not processed\. \(Reference: X1\)$/));
});

test('an answer without a token does not sign in', async () => {
  pages['/api/v1.1/user/login.php'] = [200, { status: 1, data: { user: { user_id: 'u1' }, access: {} } }];
  await assert.rejects(enter(), refused(/Could not sign in/));
});

test('a server that needs a newer app, or has no database, says so', async () => {
  pages['/api/v1.1/health'] = [200, { status: 'ok', minAppVersion: '3.1.0' }];
  await assert.rejects(enter(), refused(/newer version of the app/));
  pages['/api/v1.1/health'] = [503, { status: 'unavailable' }];
  await assert.rejects(enter(), refused(/database is not available/));
});

test('no connection is not called a wrong server', async () => {
  const entry = { url: 'http://127.0.0.1:1', userName: 'test', password: 'secret' };
  await assert.rejects(signIn(entry, device), error => error instanceof ServerError && error.kind === 'offline');
});

test('the server URL is cleaned', () => {
  assert.equal(cleanUrl(' lab.example.org/ '), 'https://lab.example.org');
  assert.equal(cleanUrl('HTTPS://lab.example.org\u200b//'), 'https://lab.example.org');
  assert.equal(cleanUrl('http://10.0.0.5:8080/intelis'), 'http://10.0.0.5:8080/intelis');
  assert.equal(cleanUrl('  '), '');
});

test('the form names each wrong field', () => {
  assert.deepEqual(Object.keys(checkEntry({ url: '', userName: '', password: '' }, false)), ['url', 'userName', 'password']);
  assert.deepEqual(checkEntry({ url: 'lab.example.org', userName: 'abc', password: 'abc' }, false), {});
  assert.match(checkEntry({ url: 'http://lab.example.org', userName: 'abc', password: 'abc' }, false).url, /https/);
  assert.deepEqual(checkEntry({ url: 'http://lab.example.org', userName: 'abc', password: 'abc' }, true), {});
  assert.match(checkEntry({ url: 'lab example', userName: 'ab', password: 'abc' }, false).userName, /3 characters/);
});

test('versions are compared as numbers', () => {
  assert.equal(isOlder('3.0.0', '3.0.0'), false);
  assert.equal(isOlder('2.10.0', '2.9.9'), false);
  assert.equal(isOlder('2.9', '2.9.1'), true);
});

test('nobody signs in on a blocked tablet', async () => {
  pages['/api/v1.1/user/login.php'] = [200, { ...signedIn, deviceBlocked: true }];
  await assert.rejects(enter(), TabletBlocked);
});
