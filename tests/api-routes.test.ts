import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_SIGN_IN_FAILURES } from '../lib/accounts.ts';
import { routeApiRequest } from '../lib/api-routes.ts';
import { MAX_RESET_FAILURES } from '../lib/password-resets.ts';
import type { Sql } from '../lib/db.ts';
import { GarminApiError } from '../lib/garmin.ts';
import { GarminKeyEncryption } from '../lib/garmin-key-encryption.ts';
import {
  createTestDatabase,
  type TestDatabase,
} from './support/test-database.ts';

const SETUP_INVITE_CODE = 'first-account-setup-code';
const ADMIN = { email: 'erin@example.test', password: 'correct horse battery' };
const FRIEND = { email: 'friend@example.test', password: 'friendly password' };
const GARMIN_KEY_GARMIN_ACCEPTS = 'garmin-key-that-works';

const encryption = new GarminKeyEncryption('test encryption secret');
let usersSyncStartedFor: number[] = [];

async function checkGarminKey(garminKey: string) {
  if (garminKey !== GARMIN_KEY_GARMIN_ACCEPTS)
    throw new GarminApiError(401, 'https://garmin.example.test/token', '');
}

let testDatabase: TestDatabase;
let sql: Sql;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  sql = testDatabase.sql;
});

beforeEach(async () => {
  await testDatabase.clearTables();
  usersSyncStartedFor = [];
});

interface ApiCall {
  method?: string;
  body?: unknown;
  sessionCookie?: string;
}

function callApi(
  path: string,
  { method = 'GET', body, sessionCookie }: ApiCall = {},
) {
  const headers = new Headers();
  if (body !== undefined) headers.set('content-type', 'application/json');
  if (sessionCookie) headers.set('cookie', sessionCookie);
  return routeApiRequest(
    new Request(`https://api.example.test${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    {
      sql,
      setupInviteCode: SETUP_INVITE_CODE,
      garminKeyServices: {
        encryption,
        checkGarminKey,
        startSyncForUser: (userId) => usersSyncStartedFor.push(userId),
      },
    },
  );
}

function readSessionCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) throw new Error('The response set no cookie');
  return setCookie.split(';')[0];
}

async function signUpAdmin() {
  const response = await callApi('/sign-up', {
    method: 'POST',
    body: { ...ADMIN, inviteCode: SETUP_INVITE_CODE },
  });
  return readSessionCookie(response);
}

async function createInviteCode(sessionCookie: string): Promise<string> {
  const response = await callApi('/invites', { method: 'POST', sessionCookie });
  return ((await response.json()) as { code: string }).code;
}

async function signUpFriend(adminCookie: string) {
  const response = await callApi('/sign-up', {
    method: 'POST',
    body: { ...FRIEND, inviteCode: await createInviteCode(adminCookie) },
  });
  return readSessionCookie(response);
}

async function insertActivity(
  id: number,
  name: string,
  userEmail: string | null,
) {
  await sql`
    INSERT INTO activities (id, name, start_date, user_id)
    VALUES (${id}, ${name}, '2026-11-20T08:00:00Z', (SELECT id FROM users WHERE email = ${userEmail}))
  `;
}

async function insertActivityWithDistance(
  id: number,
  name: string,
  distanceMetres: number | null,
) {
  await sql`
    INSERT INTO activities (id, name, start_date, distance_m, user_id)
    VALUES (${id}, ${name}, '2026-11-20T08:00:00Z', ${distanceMetres}, (SELECT id FROM users WHERE email = ${ADMIN.email}))
  `;
}

async function listActivityNames(sessionCookie: string, search = '') {
  const response = await callApi(`/activities${search}`, { sessionCookie });
  const { activities } = (await response.json()) as {
    activities: Array<{ name: string }>;
  };
  return activities.map(({ name }) => name);
}

describe('the API', () => {
  describe('signing up', () => {
    describe('with the setup invite code', () => {
      describe('when nobody has an account yet', () => {
        it('creates an admin account and signs it in', async () => {
          const response = await callApi('/sign-up', {
            method: 'POST',
            body: { ...ADMIN, inviteCode: SETUP_INVITE_CODE },
          });
          expect(response.status).toBe(201);
          const session = await callApi('/session', {
            sessionCookie: readSessionCookie(response),
          });
          expect(await session.json()).toEqual({
            email: ADMIN.email,
            isAdmin: true,
            garminKey: null,
          });
        });

        it('gives the account the activities synced before there were accounts', async () => {
          await insertActivity(1, 'Morning run', null);
          const adminCookie = await signUpAdmin();
          expect(await listActivityNames(adminCookie)).toEqual(['Morning run']);
        });
      });

      describe('when someone already has an account', () => {
        it('rejects it', async () => {
          await signUpAdmin();
          const response = await callApi('/sign-up', {
            method: 'POST',
            body: { ...FRIEND, inviteCode: SETUP_INVITE_CODE },
          });
          expect(response.status).toBe(403);
        });
      });
    });

    describe('with an invite from the admin', () => {
      it('creates an account that is not an admin', async () => {
        const friendCookie = await signUpFriend(await signUpAdmin());
        const session = await callApi('/session', {
          sessionCookie: friendCookie,
        });
        expect(await session.json()).toEqual({
          email: FRIEND.email,
          isAdmin: false,
          garminKey: null,
        });
      });

      describe('that has already been used', () => {
        it('rejects it', async () => {
          const inviteCode = await createInviteCode(await signUpAdmin());
          await callApi('/sign-up', {
            method: 'POST',
            body: { ...FRIEND, inviteCode },
          });
          const response = await callApi('/sign-up', {
            method: 'POST',
            body: {
              email: 'another@example.test',
              password: 'another password',
              inviteCode,
            },
          });
          expect(response.status).toBe(403);
        });
      });

      describe('for an email that already has an account', () => {
        it('rejects it', async () => {
          const adminCookie = await signUpAdmin();
          const response = await callApi('/sign-up', {
            method: 'POST',
            body: {
              email: ' ERIN@example.test',
              password: 'a different password',
              inviteCode: await createInviteCode(adminCookie),
            },
          });
          expect(response.status).toBe(409);
        });
      });
    });

    describe('with a code nobody issued', () => {
      it('rejects it', async () => {
        await signUpAdmin();
        const response = await callApi('/sign-up', {
          method: 'POST',
          body: { ...FRIEND, inviteCode: 'made-up-code' },
        });
        expect(response.status).toBe(403);
      });
    });
  });

  describe('signing in', () => {
    beforeEach(async () => {
      await signUpAdmin();
    });

    describe('with the right password', () => {
      it('starts a session', async () => {
        const response = await callApi('/sign-in', {
          method: 'POST',
          body: ADMIN,
        });
        expect(response.status).toBe(200);
        const session = await callApi('/session', {
          sessionCookie: readSessionCookie(response),
        });
        expect(session.status).toBe(200);
      });
    });

    describe('with the wrong password', () => {
      it('rejects it', async () => {
        const response = await callApi('/sign-in', {
          method: 'POST',
          body: { ...ADMIN, password: 'wrong password' },
        });
        expect(response.status).toBe(401);
      });
    });

    describe(`after ${MAX_SIGN_IN_FAILURES} wrong passwords`, () => {
      it('rejects even the right password for a while', async () => {
        for (let attempt = 0; attempt < MAX_SIGN_IN_FAILURES; attempt++) {
          await callApi('/sign-in', {
            method: 'POST',
            body: { ...ADMIN, password: 'wrong password' },
          });
        }
        const response = await callApi('/sign-in', {
          method: 'POST',
          body: ADMIN,
        });
        expect(response.status).toBe(429);
      });
    });
  });

  describe('signing out', () => {
    it('ends the session', async () => {
      const adminCookie = await signUpAdmin();
      await callApi('/sign-out', {
        method: 'POST',
        sessionCookie: adminCookie,
      });
      const session = await callApi('/session', { sessionCookie: adminCookie });
      expect(session.status).toBe(401);
    });
  });

  describe('listing activities', () => {
    describe('without a session', () => {
      it('asks the caller to sign in', async () => {
        const response = await callApi('/activities');
        expect(response.status).toBe(401);
      });
    });

    describe('when two people have activities', () => {
      it('shows each person only their own', async () => {
        const adminCookie = await signUpAdmin();
        const friendCookie = await signUpFriend(adminCookie);
        await insertActivity(1, "Erin's run", ADMIN.email);
        await insertActivity(2, "Friend's ride", FRIEND.email);

        expect(await listActivityNames(adminCookie)).toEqual(["Erin's run"]);
        expect(await listActivityNames(friendCookie)).toEqual([
          "Friend's ride",
        ]);
      });
    });

    describe('sorted by distance', () => {
      let adminCookie: string;

      beforeEach(async () => {
        adminCookie = await signUpAdmin();
        await insertActivityWithDistance(1, 'Long run', 21_000);
        await insertActivityWithDistance(2, 'Treadmill', null);
        await insertActivityWithDistance(3, 'Short run', 5_000);
      });

      describe('shortest first', () => {
        it('lists activities with no distance last', async () => {
          expect(
            await listActivityNames(
              adminCookie,
              '?sort=distance&order=ascending',
            ),
          ).toEqual(['Short run', 'Long run', 'Treadmill']);
        });
      });

      describe('longest first', () => {
        it('lists activities with no distance last', async () => {
          expect(
            await listActivityNames(
              adminCookie,
              '?sort=distance&order=descending',
            ),
          ).toEqual(['Long run', 'Short run', 'Treadmill']);
        });
      });
    });

    describe('sorted by name', () => {
      it('ignores capital letters', async () => {
        const adminCookie = await signUpAdmin();
        await insertActivity(1, 'Zoo loop', ADMIN.email);
        await insertActivity(2, 'beach walk', ADMIN.email);
        await insertActivity(3, 'Canal ride', ADMIN.email);

        expect(
          await listActivityNames(adminCookie, '?sort=name&order=ascending'),
        ).toEqual(['beach walk', 'Canal ride', 'Zoo loop']);
      });
    });

    describe('searching by name with a word to leave out', () => {
      it('lists the matching names without that word in any case', async () => {
        const adminCookie = await signUpAdmin();
        await insertActivity(1, 'Park run', ADMIN.email);
        await insertActivity(2, 'Park run SPRINTS', ADMIN.email);
        await insertActivity(3, 'Beach run', ADMIN.email);
        await insertActivity(4, 'Sprint session', ADMIN.email);

        expect(
          await listActivityNames(
            adminCookie,
            '?sort=name&order=ascending&name=run%20-sprint',
          ),
        ).toEqual(['Beach run', 'Park run']);
      });
    });
  });

  describe('favourite places', () => {
    describe('when someone else saved a place', () => {
      it("doesn't list it", async () => {
        const adminCookie = await signUpAdmin();
        const friendCookie = await signUpFriend(adminCookie);
        await callApi('/favourite-locations', {
          method: 'POST',
          sessionCookie: adminCookie,
          body: { name: 'Home', lat: -37.81, lng: 144.96 },
        });

        const response = await callApi('/favourite-locations', {
          sessionCookie: friendCookie,
        });
        expect(await response.json()).toEqual([]);
      });

      it("doesn't let them remove it", async () => {
        const adminCookie = await signUpAdmin();
        const friendCookie = await signUpFriend(adminCookie);
        const saved = await callApi('/favourite-locations', {
          method: 'POST',
          sessionCookie: adminCookie,
          body: { name: 'Home', lat: -37.81, lng: 144.96 },
        });
        const { id } = (await saved.json()) as { id: number };

        const response = await callApi(`/favourite-locations/${id}`, {
          method: 'DELETE',
          sessionCookie: friendCookie,
        });
        expect(response.status).toBe(404);
      });
    });
  });

  describe('creating an invite', () => {
    describe('as someone who is not the admin', () => {
      it('is refused', async () => {
        const friendCookie = await signUpFriend(await signUpAdmin());
        const response = await callApi('/invites', {
          method: 'POST',
          sessionCookie: friendCookie,
        });
        expect(response.status).toBe(403);
      });
    });
  });
  describe('saving a Garmin key', () => {
    const saveGarminKey = (sessionCookie: string, garminKey: string) =>
      callApi('/garmin-key', {
        method: 'PUT',
        sessionCookie,
        body: { garminKey },
      });

    describe('that Garmin accepts', () => {
      it('shows the key as saved', async () => {
        const adminCookie = await signUpAdmin();
        await saveGarminKey(adminCookie, GARMIN_KEY_GARMIN_ACCEPTS);
        const session = await callApi('/session', {
          sessionCookie: adminCookie,
        });
        const { garminKey } = (await session.json()) as {
          garminKey: { savedAt: string; isRejected: boolean };
        };
        expect(garminKey.isRejected).toBe(false);
        expect(Temporal.Instant.from(garminKey.savedAt)).toBeInstanceOf(
          Temporal.Instant,
        );
      });

      it('stores it encrypted', async () => {
        const adminCookie = await signUpAdmin();
        await saveGarminKey(adminCookie, GARMIN_KEY_GARMIN_ACCEPTS);
        const [{ stored }] = (await sql`
          SELECT garmin_key_encrypted AS stored FROM users
        `) as Array<{ stored: string }>;
        expect(stored).not.toContain(GARMIN_KEY_GARMIN_ACCEPTS);
        expect(encryption.decryptGarminKey(stored)).toBe(
          GARMIN_KEY_GARMIN_ACCEPTS,
        );
      });

      it('starts a sync for that person', async () => {
        const adminCookie = await signUpAdmin();
        await saveGarminKey(adminCookie, GARMIN_KEY_GARMIN_ACCEPTS);
        expect(usersSyncStartedFor).toEqual([1]);
      });

      describe('after a sync found the old key rejected', () => {
        it('shows the new key as working', async () => {
          const adminCookie = await signUpAdmin();
          await saveGarminKey(adminCookie, GARMIN_KEY_GARMIN_ACCEPTS);
          await sql`UPDATE users SET is_garmin_key_rejected = true`;

          const response = await saveGarminKey(
            adminCookie,
            GARMIN_KEY_GARMIN_ACCEPTS,
          );
          expect(await response.json()).toMatchObject({ isRejected: false });
        });
      });
    });

    describe('that Garmin rejects', () => {
      it('refuses it without starting a sync', async () => {
        const adminCookie = await signUpAdmin();
        const response = await saveGarminKey(adminCookie, 'mistyped-key');
        expect(response.status).toBe(400);
        expect(usersSyncStartedFor).toEqual([]);
      });
    });
  });

  describe('removing the Garmin key', () => {
    it('shows the person as having no key', async () => {
      const adminCookie = await signUpAdmin();
      await callApi('/garmin-key', {
        method: 'PUT',
        sessionCookie: adminCookie,
        body: { garminKey: GARMIN_KEY_GARMIN_ACCEPTS },
      });
      await callApi('/garmin-key', {
        method: 'DELETE',
        sessionCookie: adminCookie,
      });
      const session = await callApi('/session', { sessionCookie: adminCookie });
      expect(await session.json()).toMatchObject({ garminKey: null });
    });
  });

  describe('syncing now', () => {
    describe('without a Garmin key', () => {
      it('asks for the key first', async () => {
        const adminCookie = await signUpAdmin();
        const response = await callApi('/sync-now', {
          method: 'POST',
          sessionCookie: adminCookie,
        });
        expect(response.status).toBe(409);
        expect(usersSyncStartedFor).toEqual([]);
      });
    });

    describe('with a Garmin key', () => {
      it("starts that person's sync", async () => {
        const adminCookie = await signUpAdmin();
        const friendCookie = await signUpFriend(adminCookie);
        await callApi('/garmin-key', {
          method: 'PUT',
          sessionCookie: friendCookie,
          body: { garminKey: GARMIN_KEY_GARMIN_ACCEPTS },
        });
        usersSyncStartedFor = [];

        await callApi('/sync-now', {
          method: 'POST',
          sessionCookie: friendCookie,
        });
        expect(usersSyncStartedFor).toEqual([2]);
      });
    });
  });
  describe('resetting a password', () => {
    const NEW_PASSWORD = 'a brand new password';

    async function createResetCode(adminCookie: string, email: string) {
      const response = await callApi('/password-reset-links', {
        method: 'POST',
        sessionCookie: adminCookie,
        body: { email },
      });
      return ((await response.json()) as { code: string }).code;
    }

    const resetPassword = (resetCode: string) =>
      callApi('/reset-password', {
        method: 'POST',
        body: { resetCode, password: NEW_PASSWORD },
      });

    describe('with a link the admin made', () => {
      it('lets the person sign in with the new password', async () => {
        const adminCookie = await signUpAdmin();
        await signUpFriend(adminCookie);
        await resetPassword(await createResetCode(adminCookie, FRIEND.email));

        const response = await callApi('/sign-in', {
          method: 'POST',
          body: { email: FRIEND.email, password: NEW_PASSWORD },
        });
        expect(response.status).toBe(200);
      });

      it("ends the person's other sessions", async () => {
        const adminCookie = await signUpAdmin();
        const friendCookie = await signUpFriend(adminCookie);
        await resetPassword(await createResetCode(adminCookie, FRIEND.email));

        const session = await callApi('/session', {
          sessionCookie: friendCookie,
        });
        expect(session.status).toBe(401);
      });

      describe('that has already been used', () => {
        it('rejects it', async () => {
          const adminCookie = await signUpAdmin();
          await signUpFriend(adminCookie);
          const resetCode = await createResetCode(adminCookie, FRIEND.email);
          await resetPassword(resetCode);

          const response = await resetPassword(resetCode);
          expect(response.status).toBe(403);
        });
      });
    });

    describe('with the setup invite code', () => {
      it("resets the admin's password", async () => {
        await signUpAdmin();
        await resetPassword(SETUP_INVITE_CODE);

        const response = await callApi('/sign-in', {
          method: 'POST',
          body: { email: ADMIN.email, password: NEW_PASSWORD },
        });
        expect(response.status).toBe(200);
      });
    });

    describe(`after ${MAX_RESET_FAILURES} codes nobody issued`, () => {
      it('rejects even a real code for a while', async () => {
        await signUpAdmin();
        for (let attempt = 0; attempt < MAX_RESET_FAILURES; attempt++) {
          await resetPassword(`guess-${attempt}`);
        }
        const response = await resetPassword(SETUP_INVITE_CODE);
        expect(response.status).toBe(429);
      });
    });

    describe('when someone who is not the admin asks for a link', () => {
      it('is refused', async () => {
        const friendCookie = await signUpFriend(await signUpAdmin());
        const response = await callApi('/password-reset-links', {
          method: 'POST',
          sessionCookie: friendCookie,
          body: { email: ADMIN.email },
        });
        expect(response.status).toBe(403);
      });
    });
  });
});
