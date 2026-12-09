import {
  generateGameToken,
  generateOpaqueToken,
  hashPassword,
  legacyPbMd5,
  sha256Hex,
  verifyPassword,
} from './password.util';

describe('password.util', () => {
  it('hashes and verifies password with scrypt', async () => {
    const hash = await hashPassword('Kuryo@2026!');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(verifyPassword('Kuryo@2026!', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPass!', hash)).resolves.toBe(false);
  });

  it('produces legacy MD5 matching PointBlank.Auth expectations', () => {
    expect(legacyPbMd5('nS7dmBJHyTcR74')).toBe('493ea5aa2f6275ee61343f82b0ad974b');
  });

  it('generates opaque hex tokens and sha256 digests', () => {
    const token = generateOpaqueToken(32);
    expect(token).toHaveLength(64);
    expect(sha256Hex(token)).toHaveLength(64);
    expect(generateGameToken()).toHaveLength(32);
  });
});
