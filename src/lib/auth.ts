import { User } from '../../types';

// Pure TypeScript SHA-256 for deterministic client-side password hashing (works in all contexts)
const rightRotate = (value: number, amount: number): number =>
  (value >>> amount) | (value << (32 - amount));

export const hashPassword = (input: string): string => {
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = input.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, number> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  const encoder = new TextEncoder();
  const bytes = encoder.encode(input);
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const bitLenHi = Math.floor((bytes.length * 8) / maxWord);
  const bitLenLo = (bytes.length * 8) >>> 0;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, bitLenHi, false);
  view.setUint32(paddedLength - 4, bitLenLo, false);

  for (let i = 0; i < paddedLength; i += 4) {
    words.push(view.getUint32(i, false));
  }

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  void asciiBitLength;
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
};

const SALT_PREFIX = 'engenho_pao_v1:';

export const createPasswordHash = (password: string): string =>
  hashPassword(`${SALT_PREFIX}${password}`);

export const verifyUserPassword = (user: User, plainPassword: string): boolean => {
  if (!user.passwordHash) {
    // Legacy migrated account fallback
    if (user.username === 'admin' || user.email === 'admin@engenhodopao.com') {
      return plainPassword === 'admin';
    }
    return false;
  }
  return user.passwordHash === createPasswordHash(plainPassword);
};

export const normalizeUsername = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.');

export const buildDefaultUsers = (): User[] => [
  {
    id: 'user-admin-1',
    name: 'Administrador',
    username: 'admin',
    email: 'admin@engenhodopao.com',
    role: 'admin',
    passwordHash: createPasswordHash('admin'),
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-op-1',
    name: 'Operador Balcão',
    username: 'operador',
    email: 'operador@engenhodopao.com',
    role: 'user',
    passwordHash: createPasswordHash('1234'),
    createdAt: new Date().toISOString(),
  },
];

export const normalizeStoredUsers = (stored: any[]): User[] => {
  if (!Array.isArray(stored) || stored.length === 0) {
    return buildDefaultUsers();
  }

  const normalized: User[] = stored.map((raw, idx) => {
    const email = String(raw?.email || '').trim();
    const isLegacyAdmin =
      raw?.role === 'admin' &&
      (raw?.username === 'admin' || email === 'admin@engenhodopao.com' || idx === 0);

    const derivedUsername =
      raw?.username
        ? normalizeUsername(String(raw.username))
        : isLegacyAdmin
          ? 'admin'
          : email
            ? normalizeUsername(email.split('@')[0])
            : `usuario${idx + 1}`;

    let passwordHash: string | undefined = raw?.passwordHash;
    if (!passwordHash) {
      if (isLegacyAdmin) {
        passwordHash = createPasswordHash('admin');
      } else if (derivedUsername === 'operador') {
        passwordHash = createPasswordHash('1234');
      } else {
        passwordHash = createPasswordHash('1234');
      }
    }

    return {
      id: String(raw?.id || `user-${idx + 1}`),
      name: String(raw?.name || (isLegacyAdmin ? 'Administrador' : 'Usuário')),
      username: derivedUsername,
      email: email || `${derivedUsername}@engenhodopao.com`,
      role: raw?.role === 'admin' ? 'admin' : 'user',
      passwordHash,
      createdAt: String(raw?.createdAt || new Date().toISOString()),
    };
  });

  const isLegacyMigration = stored.every((raw) => !raw?.passwordHash);

  // Guarantee at least one admin account always exists
  if (!normalized.some((u) => u.role === 'admin')) {
    normalized.unshift(buildDefaultUsers()[0]);
  }

  // On one-time migration from legacy single-admin storage, seed default operator account
  if (isLegacyMigration && !normalized.some((u) => u.role === 'user')) {
    normalized.push(buildDefaultUsers()[1]);
  }

  return normalized;
};

export const authenticateUser = (
  users: User[],
  identifier: string,
  password: string
): User | null => {
  const normalizedInput = identifier.trim().toLowerCase();
  if (!normalizedInput || !password) return null;

  const matched = users.find(
    (u) =>
      u.username.trim().toLowerCase() === normalizedInput ||
      u.email.trim().toLowerCase() === normalizedInput
  );
  if (!matched) return null;

  return verifyUserPassword(matched, password) ? matched : null;
};
