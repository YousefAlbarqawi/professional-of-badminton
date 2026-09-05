/**
 * Who a read is being made on behalf of.
 *
 * A guest holds no session at all: he has tapped *Enter as guest* on the
 * welcome screen and has not signed in. App Store guideline 5.1.1(v) is why
 * he exists — the parts of this app that are not account based may not sit
 * behind the sign-in wall — and BUILD-SPEC 14.1a is what he can see.
 *
 * It changes one thing about a read: which relation it goes through. The
 * anonymous role is granted a small, windowed view of the world and nothing
 * else, so a guest reads those views and a member reads the tables. Every
 * other question about who may see what is still RLS's to answer.
 *
 * `member` covers players and staff alike. The policies already tell those two
 * apart, and no caller needs to.
 */
export type Audience = 'member' | 'guest';
