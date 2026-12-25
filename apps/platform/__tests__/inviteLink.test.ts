import { describe, expect, it } from 'vitest';
import { buildInviteLink, joinRoute, normalizeInviteCode } from '../src/composables/inviteLink';

describe('invite link', () => {
  it('accepts invite codes in any case and rejects everything else', () => {
    expect(normalizeInviteCode(' abc234 ')).toBe('ABC234');
    for (const value of ['ABC', 'ABC2345', 'AB-234', '', undefined, ['ABC234']]) {
      expect(normalizeInviteCode(value)).toBeNull();
    }
  });

  it('sends visitors without a session to the prefilled join form', () => {
    expect(buildInviteLink('https://play.example', 'ABC234')).toBe(
      'https://play.example/party/ABC234'
    );
    expect(joinRoute('abc234')).toEqual({ path: '/', query: { tab: 'join', code: 'ABC234' } });
    expect(joinRoute('nonsense')).toEqual({ path: '/' });
  });
});
