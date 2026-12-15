import {
  createConnection,
  type Connection,
  type ResultSetHeader,
  type RowDataPacket,
} from 'mysql2/promise';
import { generateRandomUnusableBcryptHash, hashBcryptPassword } from './bcryptPure';
import { getHyperdriveBinding } from './cloudflareEnv';

export interface VzAccountOidcProfile {
  sub: string;
  preferredUsername: string;
  fullName: string;
  givenName: string;
  familyName: string;
  primaryEmail: string;
  vzMail: string;
  emailVerified: boolean;
  vzMailActivated: boolean;
}

export interface ProvisionedOjsUser {
  userId: number;
  username: string;
  email: string;
  fullName: string;
  isNewUser: boolean;
  needsPasswordSetup: boolean;
  disabled: boolean;
}

function isPlaceholderHyperdrive(hd: Hyperdrive | undefined): boolean {
  if (!hd || !hd.host) return true;
  return hd.host === '127.0.0.1' && hd.password === 'ojs';
}

async function withWriteHyperdrive<T>(
  env: Env,
  fn: (conn: Connection) => Promise<T>,
): Promise<T> {
  const hd =
    getHyperdriveBinding(env, 'HYPERDRIVE_FRESH') ??
    getHyperdriveBinding(env, 'HYPERDRIVE');
  if (!hd || isPlaceholderHyperdrive(hd)) {
    throw new Error('OJS database connection is not configured.');
  }

  const conn = await createConnection({
    host: hd.host,
    port: hd.port,
    user: hd.user,
    password: hd.password,
    database: hd.database,
    connectTimeout: 6000,
    disableEval: true,
  });

  try {
    return await fn(conn);
  } finally {
    try {
      await conn.end();
    } catch {
      // Ignore close failure
    }
  }
}

async function upsertUserSetting(
  conn: Connection,
  userId: number,
  locale: string,
  settingName: string,
  settingValue: string,
): Promise<void> {
  await conn.query(
    `INSERT INTO user_settings (user_id, locale, setting_name, setting_value)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [userId, locale, settingName, settingValue],
  );
}

function normalizeCandidateUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .replace(/[._-]{2,}/g, '.');
  if (cleaned.length >= 3) {
    return cleaned.slice(0, 32);
  }
  return 'vzscholar';
}

async function resolveAvailableOjsUsername(
  conn: Connection,
  preferredRaw: string,
): Promise<string> {
  const base = normalizeCandidateUsername(preferredRaw);
  const [firstCheck] = await conn.query<RowDataPacket[]>(
    'SELECT user_id FROM users WHERE LOWER(username) = ? LIMIT 1',
    [base],
  );
  if (firstCheck.length === 0) {
    return base;
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const suffixBytes = crypto.getRandomValues(new Uint8Array(2));
    const suffix = String(((suffixBytes[0] << 8) | suffixBytes[1]) % 9000 + 1000);
    const candidate = `${base.slice(0, 27)}${suffix}`;
    const [check] = await conn.query<RowDataPacket[]>(
      'SELECT user_id FROM users WHERE LOWER(username) = ? LIMIT 1',
      [candidate],
    );
    if (check.length === 0) {
      return candidate;
    }
  }

  const fallbackBytes = crypto.getRandomValues(new Uint8Array(4));
  const hex = Array.from(fallbackBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `vz_${hex}`.slice(0, 32);
}

function splitNameParts(profile: VzAccountOidcProfile, fallbackHandle: string): {
  given: string;
  family: string;
  display: string;
} {
  const givenRaw = profile.givenName.trim();
  const familyRaw = profile.familyName.trim();
  const fullRaw = profile.fullName.trim();

  if (givenRaw) {
    return {
      given: givenRaw.slice(0, 64),
      family: familyRaw.slice(0, 64),
      display: (fullRaw || `${givenRaw} ${familyRaw}`.trim()).slice(0, 128),
    };
  }

  if (fullRaw) {
    const tokens = fullRaw.split(/\s+/).filter(Boolean);
    const given = (tokens[0] || fallbackHandle).slice(0, 64);
    const family = tokens.slice(1).join(' ').slice(0, 64);
    return { given, family, display: fullRaw.slice(0, 128) };
  }

  return {
    given: fallbackHandle.slice(0, 64),
    family: '',
    display: fallbackHandle.slice(0, 128),
  };
}

async function ensureDefaultAuthorReaderGroups(
  conn: Connection,
  userId: number,
): Promise<void> {
  try {
    const [existingRows] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS cnt FROM user_user_groups WHERE user_id = ?',
      [userId],
    );
    if (Number(existingRows[0]?.cnt ?? 0) > 0) {
      return;
    }

    // Role IDs per OJS 3.6 registry/userGroups.xml: 65536 = Author, 1048576 = Reader
    const [groupRows] = await conn.query<RowDataPacket[]>(
      `SELECT ug.user_group_id, ug.role_id
       FROM user_groups ug
       INNER JOIN journals j ON j.journal_id = ug.context_id
       WHERE j.enabled = 1
         AND ug.permit_self_registration = 1
         AND ug.role_id IN (65536, 1048576)`,
    );
    if (groupRows.length === 0) {
      return;
    }

    const [colRows] = await conn.query<RowDataPacket[]>(
      `SELECT column_name, is_nullable
       FROM information_schema.columns
       WHERE table_schema = DATABASE()
         AND table_name = 'user_user_groups'`,
    );
    const colMap = new Map<string, string>();
    for (const c of colRows) {
      const name = String(c.column_name ?? c.COLUMN_NAME ?? '').toLowerCase();
      const nullable = String(c.is_nullable ?? c.IS_NULLABLE ?? 'YES').toUpperCase();
      if (name) colMap.set(name, nullable);
    }

    const hasDateStart = colMap.has('date_start');
    const dateStartRequired = colMap.get('date_start') === 'NO';
    const hasMasthead = colMap.has('masthead');

    for (const grp of groupRows) {
      const groupId = Number(grp.user_group_id);
      if (!Number.isFinite(groupId) || groupId <= 0) continue;

      const columns = ['user_group_id', 'user_id'];
      const placeholders = ['?', '?'];
      const values: unknown[] = [groupId, userId];

      if (hasDateStart && dateStartRequired) {
        columns.push('date_start');
        placeholders.push('UTC_TIMESTAMP()');
      } else if (hasDateStart) {
        columns.push('date_start');
        placeholders.push('NULL');
      }
      if (hasMasthead) {
        columns.push('masthead');
        placeholders.push('?');
        values.push(1);
      }

      await conn.query(
        `INSERT IGNORE INTO user_user_groups (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`,
        values,
      );
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        message: 'ojs_sso_group_enroll_skipped',
        userId,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}

export async function provisionOrSyncOjsSsoUser(
  env: Env,
  profile: VzAccountOidcProfile,
): Promise<ProvisionedOjsUser> {
  const emailVerified = profile.emailVerified;
  const vzMailActivated = profile.vzMailActivated;
  const primaryEmail = profile.primaryEmail.trim().toLowerCase();
  const vzMail = profile.vzMail.trim().toLowerCase();
  const preferredUsername = profile.preferredUsername.trim().toLowerCase();

  const candidateEmails = Array.from(
    new Set(
      [
        emailVerified && primaryEmail ? primaryEmail : '',
        (vzMailActivated || emailVerified) && vzMail ? vzMail : '',
        (vzMailActivated || emailVerified) && preferredUsername
          ? `${preferredUsername}@imy.li`
          : '',
        (vzMailActivated || emailVerified) && preferredUsername
          ? `${preferredUsername}@vz.gay`
          : '',
      ].filter((e) => e.includes('@')),
    ),
  );

  const primaryContactEmail =
    (emailVerified && primaryEmail) || (vzMailActivated && vzMail) || '';
  if (!primaryContactEmail || candidateEmails.length === 0) {
    throw new Error('unverified_email');
  }

  const authStr = `vz:${profile.sub}`;
  const fallbackHandle = preferredUsername || primaryContactEmail.split('@')[0] || 'vzscholar';
  const nameParts = splitNameParts(profile, fallbackHandle);

  return withWriteHyperdrive(env, async (conn) => {
    const [bySub] = await conn.query<RowDataPacket[]>(
      'SELECT user_id, username, email, auth_str, disabled FROM users WHERE auth_str = ? LIMIT 1',
      [authStr],
    );

    let matchedRow = bySub[0];
    if (!matchedRow) {
      const inPlaceholders = candidateEmails.map(() => '?').join(', ');
      const [byEmail] = await conn.query<RowDataPacket[]>(
        `SELECT user_id, username, email, auth_str, disabled
         FROM users
         WHERE LOWER(email) IN (${inPlaceholders})
         ORDER BY user_id ASC
         LIMIT 1`,
        candidateEmails,
      );
      matchedRow = byEmail[0];
    }

    if (matchedRow) {
      const userId = Number(matchedRow.user_id);
      const username = String(matchedRow.username || fallbackHandle);
      const email = String(matchedRow.email || primaryContactEmail);
      const disabled = Number(matchedRow.disabled ?? 0) === 1;

      if (disabled) {
        return {
          userId,
          username,
          email,
          fullName: nameParts.display,
          isNewUser: false,
          needsPasswordSetup: false,
          disabled: true,
        };
      }

      await conn.query(
        `UPDATE users
         SET auth_str = ?,
             date_validated = COALESCE(date_validated, UTC_TIMESTAMP()),
             date_last_login = UTC_TIMESTAMP()
         WHERE user_id = ?`,
        [authStr, userId],
      );

      const [existingSettingsRows] = await conn.query<RowDataPacket[]>(
        `SELECT locale, setting_name, setting_value
         FROM user_settings
         WHERE user_id = ?
           AND setting_name IN ('givenName', 'familyName', 'preferredPublicName', 'vzPasswordConfigured')`,
        [userId],
      );

      const settingMap = new Map<string, string>();
      for (const s of existingSettingsRows) {
        const key = `${String(s.locale ?? '')}:${String(s.setting_name ?? '')}`;
        settingMap.set(key, String(s.setting_value ?? ''));
      }

      await upsertUserSetting(conn, userId, '', 'vzAccountSub', profile.sub);
      if (vzMail) {
        await upsertUserSetting(conn, userId, '', 'vzMail', vzMail);
      }

      for (const loc of ['id', 'en'] as const) {
        if (!settingMap.get(`${loc}:givenName`)) {
          await upsertUserSetting(conn, userId, loc, 'givenName', nameParts.given);
        }
        if (nameParts.family && !settingMap.get(`${loc}:familyName`)) {
          await upsertUserSetting(conn, userId, loc, 'familyName', nameParts.family);
        }
        if (!settingMap.get(`${loc}:preferredPublicName`)) {
          await upsertUserSetting(conn, userId, loc, 'preferredPublicName', nameParts.display);
        }
      }

      const pwConfig = settingMap.get(':vzPasswordConfigured');
      let needsPasswordSetup = false;
      if (pwConfig === undefined) {
        // Pre-existing manual OJS accounts already have their own password configured.
        await upsertUserSetting(conn, userId, '', 'vzPasswordConfigured', '1');
      } else if (pwConfig === '0') {
        needsPasswordSetup = true;
      }

      await ensureDefaultAuthorReaderGroups(conn, userId);

      const displayName =
        settingMap.get('id:preferredPublicName') ||
        settingMap.get('en:preferredPublicName') ||
        nameParts.display;

      return {
        userId,
        username,
        email,
        fullName: displayName,
        isNewUser: false,
        needsPasswordSetup,
        disabled: false,
      };
    }

    // Create new OJS account directly in remote MySQL via HYPERDRIVE_FRESH
    const username = await resolveAvailableOjsUsername(conn, fallbackHandle);
    const unusableHash = generateRandomUnusableBcryptHash();
    const profileUrl = preferredUsername ? `https://profile.vz.gay/@${preferredUsername}` : null;

    const [insertResult] = await conn.query<ResultSetHeader>(
      `INSERT INTO users (
        username, password, email, url, locales,
        date_registered, date_validated, date_last_login,
        must_change_password, auth_str, disabled, inline_help
      ) VALUES (?, ?, ?, ?, '["id","en"]', UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP(), 0, ?, 0, 1)`,
      [username, unusableHash, primaryContactEmail, profileUrl, authStr],
    );

    const newUserId = Number(insertResult.insertId);
    if (!Number.isFinite(newUserId) || newUserId <= 0) {
      throw new Error('Failed to obtain inserted OJS user_id');
    }

    for (const loc of ['id', 'en'] as const) {
      await upsertUserSetting(conn, newUserId, loc, 'givenName', nameParts.given);
      if (nameParts.family) {
        await upsertUserSetting(conn, newUserId, loc, 'familyName', nameParts.family);
      }
      await upsertUserSetting(conn, newUserId, loc, 'preferredPublicName', nameParts.display);
    }

    await upsertUserSetting(conn, newUserId, '', 'vzAccountSub', profile.sub);
    if (vzMail) {
      await upsertUserSetting(conn, newUserId, '', 'vzMail', vzMail);
    }
    await upsertUserSetting(conn, newUserId, '', 'vzPasswordConfigured', '0');

    await ensureDefaultAuthorReaderGroups(conn, newUserId);

    return {
      userId: newUserId,
      username,
      email: primaryContactEmail,
      fullName: nameParts.display,
      isNewUser: true,
      needsPasswordSetup: true,
      disabled: false,
    };
  });
}

export async function updateOjsUserPasswordViaHyperdrive(
  env: Env,
  params: {
    userId: number;
    sub: string;
    mode: 'save' | 'skip';
    newPassword?: string;
  },
): Promise<{ ok: boolean; error?: string }> {
  const authStr = `vz:${params.sub}`;

  return withWriteHyperdrive(env, async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT user_id FROM users WHERE user_id = ? AND auth_str = ? AND disabled = 0 LIMIT 1',
      [params.userId, authStr],
    );
    if (rows.length === 0) {
      return { ok: false, error: 'ACCOUNT_NOT_AUTHORIZED' };
    }

    if (params.mode === 'skip') {
      await upsertUserSetting(conn, params.userId, '', 'vzPasswordConfigured', 'skipped');
      return { ok: true };
    }

    const password = params.newPassword ?? '';
    const bcryptHash = hashBcryptPassword(password, 10);
    await conn.query(
      'UPDATE users SET password = ?, must_change_password = 0 WHERE user_id = ?',
      [bcryptHash, params.userId],
    );
    await upsertUserSetting(conn, params.userId, '', 'vzPasswordConfigured', '1');
    return { ok: true };
  });
}
