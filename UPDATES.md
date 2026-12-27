# Update the app

An update reaches tablets through Google Play or over the air.

| Change | Way |
|---|---|
| Fix in a text, a form or a page | Over the air |
| New feature | Google Play |
| Change of the database on the tablet | Google Play |
| New package, permission, icon or Android setting | Google Play |

An over-the-air update reaches only apps with the same `version` in `app.json`. If a change needs Google Play, raise `version` and `versionCode`.

## Channels

| Channel | Apps |
|---|---|
| `test` | Builds with `INTELIS_TEST_BUILD=1` |
| `production` | Releases |

Create a channel before the first app asks for it. For a few minutes, Expo keeps the answer that a channel does not exist.

## Send an update

1. Commit the change.
2. Send it to the test channel: `INTELIS_TEST_BUILD=1 npx eas-cli update --channel test --environment preview --platform android --message "<what changes>"`.
3. Open a test build and check the change.
4. Send it to the releases: `npx eas-cli update --channel production --environment production --platform android --message "<what changes>"`.

To undo an update, run `npx eas-cli update:rollback`.

## When the app restarts

The app downloads an update at a start, and at most once an hour when the user comes back to it. It restarts in two cases:

- The PIN page is open and the user has not typed a digit.
- The user taps **Update Now** on the home page.

It does not restart during a sync or over an open form. Otherwise, the next start of the app brings the update.

## Access

Every member of the Expo account needs two-factor sign-in.
