import type { RouteLocationRaw } from 'vue-router';

const INVITE_CODE = /^[A-Z0-9]{6}$/;

/** Read an invite code from an untrusted URL value, or `null` if it is not one. */
export function normalizeInviteCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return INVITE_CODE.test(code) ? code : null;
}

/** The party URL doubles as the invite link: guests without a session land on the join form. */
export function buildInviteLink(origin: string, inviteCode: string): string {
  return `${origin}/party/${inviteCode}`;
}

/** Where a visitor without a session for this party goes: the join form with the code filled in. */
export function joinRoute(inviteCode: string): RouteLocationRaw {
  const code = normalizeInviteCode(inviteCode);
  return code ? { path: '/', query: { tab: 'join', code } } : { path: '/' };
}
