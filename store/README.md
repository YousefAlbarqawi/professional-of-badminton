# Store submission

Everything BUILD-SPEC section 23 asks for that is a document rather than code.
Section 23.2's checklist is at the bottom; work down it.

| File                   | What it is                                                           |
| ---------------------- | -------------------------------------------------------------------- |
| `privacy-policy.en.md` | 23.3's privacy policy, English. Also lives at `docs/privacy-policy/` |
| `privacy-policy.ar.md` | The same, Arabic                                                     |
| `play-data-safety.md`  | 23.3's Play data safety answers, ready to copy into the console      |
| `listing.en.md`        | App Store and Play listing copy, English                             |
| `listing.ar.md`        | The same, Arabic                                                     |
| `screenshots.md`       | 23.3's screenshot plan: which screens, which sizes, both languages   |

---

## The hosted pages

23.3's privacy policy URL and section 24 question 8's password reset landing
both needed a host. Decided in phase 10, recorded in full in `OPEN-ITEMS.md`:
`docs/` off this repository, deployed by Vercel, and — since the domain was
bought — served on `professionalofbadminton.com` rather than on the generated
`.vercel.app` name.

| Page           | URL                                                   |
| -------------- | ----------------------------------------------------- |
| Privacy policy | `https://professionalofbadminton.com/privacy-policy/` |
| Password reset | `https://professionalofbadminton.com/reset-password/` |
| Delete account | `https://professionalofbadminton.com/delete-account/` |

The third page was added during the Play submission itself. Play's Data safety
form makes **Delete account URL** a required field for any app that lets users
create an account, and refuses to advance past step 2 without it — so the
in-app-only deletion this repository had documented was not enough. See
`play-data-safety.md`.

The apex is canonical and `www` redirects to it, which is the reverse of
Vercel's own default. The apex is what goes into App Store Connect, Play
Console and Supabase's redirect allow-list, and it is the same domain the mail
already sends from — one name for the product rather than two.

### Wiring the domain

DNS is at Namecheap, on **BasicDNS**, under Advanced DNS. Both records are
added and live:

| Type    | Host  | Value                                  |
| ------- | ----- | -------------------------------------- |
| `A`     | `@`   | `216.198.79.1`                         |
| `CNAME` | `www` | `d1ff9858ea0847b1.vercel-dns-017.com.` |

The `A` value is Vercel's current apex IP, not the legacy `76.76.21.21` — that
one still resolves but the dashboard recommends this one. The `CNAME` target is
issued per project and is not guessable; it came from Vercel's Domains page.

**Do not switch the nameservers to Vercel.** Namecheap's zone already carries
everything the mail depends on — the Resend DKIM key, the `send` and `rsend`
return-path records, the `p=none` DMARC record and the `eforward*` MX records
for forwarding. Vercel's nameservers would serve an empty zone, and mail to and
from `professionalofbadminton.com` would stop. Adding an `A` on `@` alongside
the existing `MX` is fine: they are different record types and do not collide.

Done, in this order:

1. ~~Vercel → the project → Settings → Domains → add
   `professionalofbadminton.com` (Production) and
   `www.professionalofbadminton.com` (308 redirect to the apex)~~ — done.
   Vercel pre-checks **"Redirect apex domains to www"** in that dialog; it has
   to be unchecked, or it inverts the choice above and makes `www` canonical.
2. ~~Add the two DNS records above at Namecheap~~ — done, and both resolve at
   `dns1.registrar-servers.com`. Vercel issued the apex certificate on its own.

Still open:

3. ~~Set `EXPO_PUBLIC_PASSWORD_RESET_URL` on the EAS `production` environment
   to the new `/reset-password/` URL~~ — done. It is inlined at build time, so
   it reaches players only in the next production build; the old URL still
   resolves until then.
4. ~~Add that same URL to `pob-prod`'s Authentication → URL Configuration →
   Redirect URLs in the Supabase dashboard~~ — done. The old Vercel and GitHub
   Pages URLs stay on the allow-list alongside it: a reset link already sitting
   in somebody's inbox still points at the old host, and Supabase matches
   `redirectTo` exactly, so removing them would break links already sent.

**The vector logo** (section 24 question 4) is no longer on this list — the
client's files are in and `assets/icon.png`, `assets/splash-icon.png` and the
Android adaptive layers are regenerated from them. What `screenshots.md` is
still waiting on is a dev build carrying the new icon, not the logo itself.

---

## Before any production build: the Node version

`package-lock.json` must be generated with **Node 22.23.1 / npm 10.9.8** — the
versions EAS's build image runs. `.nvmrc` pins it; run `nvm use` before any
`npm install` that touches the lockfile.

A lockfile generated by a newer npm (11.x resolves `@unrs/resolver-binding-wasm32-wasi`'s
`@emnapi/*` dependencies differently) installs fine locally and fails `npm ci`
on EAS, taking the build down in the Install dependencies phase within seconds.
This has now bitten twice — once during the first Android build, and again
before the first submission. To verify a lockfile before spending a build:

```
nvm use                        # 22.23.1, from .nvmrc
rm -rf /tmp/ci-check && mkdir -p /tmp/ci-check
cp package.json package-lock.json /tmp/ci-check/
cd /tmp/ci-check && npm ci
```

Exit 0 there means EAS's install phase will pass.

## 23.2, the release checklist

Both stores were submitted on 2026-09-01 and both are now waiting on a
reviewer. "Where each store stands" at the end of this section says what each
is actually blocked on, which is not the same as what is unchecked here.

- [x] The hosted pages deployed — Vercel serving `docs/`, with
      `docs/reset-password/config.js` filled with `pob-prod`'s URL and anon key
- [x] `professionalofbadminton.com` added to the Vercel project and its two DNS
      records added at Namecheap, per "Wiring the domain" above — nameservers
      and all four mail records left untouched
- [x] `https://professionalofbadminton.com/reset-password/` added to
      `pob-prod`'s Authentication → URL Configuration → Redirect URLs, with the
      older Vercel and GitHub Pages URLs left on the list
- [x] `docs/delete-account/` written and deployed. Play makes a **Delete
      account URL** a required field for any app that lets users create an
      account and will not advance past the Data safety form without one; see
      `play-data-safety.md`, which used to claim this was not applicable
- [x] `pob-prod`'s Authentication → SMTP Settings pointed at Resend (see
      "The production sender" below). Done 2026-09-02: custom SMTP on,
      `smtp.resend.com:465`, user `resend`, sending as
      `noreply@professionalofbadminton.com` under the name "Professional of
      Badminton". Verified end to end rather than by the form going green — a
      real `/auth/v1/recover` call answered 200 and the message appears in
      Resend's log with that From address, so GoTrue is genuinely reaching
      Resend and not failing silently
- [x] The **Confirm sign up** template pasted into the dashboard, byte for byte
      from `supabase/templates/confirm.html`, so the two can be diffed. This
      matters more than the sender did. Supabase locks template editing behind
      custom SMTP, so until it was configured prod was serving GoTrue's default
      body — `{{ .ConfirmationURL }}` and nothing else. The app's
      `VerifyEmailScreen` asks for a six digit code, and **no code was being
      sent at all**: every player would have found the code field useless and
      had to fall back to the link and the poll. One fix closed both, because
      the SMTP switch is what unlocks the template
- [ ] The **Reset password** template pasted into the dashboard, byte for byte
      from `supabase/templates/recovery.html`. Without it GoTrue sends
      `{{ .ConfirmationURL }}`, which under the app's PKCE client lands on
      docs/reset-password with a `?code=` the page cannot exchange, and every
      reset shows "This link has expired"
- [x] Auth email rate limit. Supabase raised it from **2 per hour** to 30 by
      itself the moment custom SMTP was enabled. Two an hour would not have
      onboarded twelve closed testers in an evening
- [x] Version bumped in `app.config.ts`, build number incremented — 1.0.0 for
      the first release. `appVersionSource: "remote"` with `autoIncrement`
      carries both counters on EAS: Android version code 7, iOS build number 4
- [x] `ITSAppUsesNonExemptEncryption: false` declared in `app.config.ts`'s
      `infoPlist`, committed **before** the first iOS build. App Store Connect
      asks the export-compliance question on every build and the answer never
      changes; adding the key afterwards would have meant discarding a finished
      build to carry a value that was known all along
- [x] Migrations applied to `pob-prod` — **before** the build is submitted,
      never after. All 44 are applied; `supabase migration list --linked`
      shows local and remote agreeing on every one, including 0042, 0043 and
      the version-alignment migration. The venue, cost, package and template
      portions of `seed.sql` are in (2 venues, 12 templates, 5 packages,
      counted against prod). The dev-only portion never went near prod
- [x] Exactly one account exists in prod, and it is not a player.
      `googleplay.review@professionalofbadminton.com` was created for the two
      review teams, auto-confirmed so the unconfigured SMTP could not block it.
      Both stores hold the same credentials. It is an ordinary `player` at
      `level_0` with `preferred_locale` `en`, so a reviewer sees what a new
      player sees, in a language they read.
      **The dashboard's "Add user" form sets no user metadata**, and
      `handle_new_user` returns early when the phone is empty (migration 0014),
      so the trigger created no profile — the `profiles` row was inserted by
      hand. Anyone repeating this must do the same or the account signs in to a
      broken app. Prod still holds zero bookings, subscriptions, payments and
      announcements.
      **That address has no mailbox.** It is on the verified domain, so mail
      sent to it leaves Resend and then bounces — one such bounce is already in
      the log, from the message used to prove SMTP works. It costs nothing
      today, because the account was created auto-confirmed and a reviewer only
      signs in. It would cost something if a reviewer ever used "forgot
      password", and bounces are the thing that erodes a sending domain's
      reputation, so add a forwarding rule at Namecheap or stop mailing it
- [x] `pob-prod` cron jobs scheduled: all seven are active — `generate-sessions`
      (03:00 Amman), `lock-expired-sessions` (03:10), `void-expired-subscriptions`
      (03:20), `purge-payment-proofs` (04:00), `advance-session-states` and
      `close-started-waitlists` (every 5 min) and `drain-push-outbox` (every 15).
      Confirmed firing, not merely registered: prod's `audit_log` carries 100
      `session_instances` rows written by the generate and advance jobs
- [x] EAS environment variables set for the `production` environment (see
      below). Eleven are set: the two Supabase values, the EAS project id, the
      WhatsApp number, the password reset URL, the CliQ alias and account name,
      the Sentry DSN, `SENTRY_ORG`, `SENTRY_PROJECT` and — still, deliberately —
      `SENTRY_DISABLE_AUTO_UPLOAD`. The CliQ pair are hardcoded fallbacks in
      `src/lib/config.ts` as well, so they are set only to allow changing the
      alias without a new build
- [x] `SENTRY_AUTH_TOKEN` set as a **secret**, then
      `SENTRY_DISABLE_AUTO_UPLOAD` deleted from the production environment — in
      that order. See "Sentry source maps" below for why the reverse fails the
      build. Done: the token is stored secret-visibility (readable only by the
      EAS builder, not by any UI) and the flag is gone, so the next production
      build uploads source maps
- [x] `eas build --profile production --platform android` — done, 2026-08-30.
      Version 1.0.0, version code 7, from commit `dcb3203`. Signed `.aab` at
      the EAS build page (build `6bc6b189-60cc-4f46-80ee-6d6eadc29a4a`)
- [x] iOS signing credentials created — see "iOS signing" below. This was not
      one command: EAS will not mint an Apple distribution certificate in a
      non-interactive build and `eas credentials` has no non-interactive mode
- [x] `eas build --profile production --platform ios` — done, 2026-09-01.
      Version 1.0.0, build number 4, from commit `a942c0e` (build
      `315657f2-d310-468e-9f7d-40dc1f2bd458`)
- [x] Smoke test on a physical iOS device and a physical Android device,
      against prod — done, confirmed by the client
- [x] Privacy policy URL (`https://professionalofbadminton.com/privacy-policy/`)
      entered in App Store Connect and in Play Console
- [x] Play data safety form completed from `play-data-safety.md` — seven data
      types, nothing shared, encrypted in transit, deletion URL supplied
- [x] Apple's App Privacy questionnaire completed and **published** — the same
      seven types in Apple's taxonomy. Crash Data is the one declared _not_
      linked to identity, which is accurate: `src/lib/monitoring.ts` sets
      `sendDefaultPii: false` and never sets a user on the Sentry scope.
      Publishing is a separate step from filling it in, and App Review will not
      accept the version until it is published
- [x] Screenshots uploaded per `screenshots.md` — all four sets, both stores,
      both languages. On the App Store they go in the **6.9"** slot, which
      lives in Media Manager rather than on the version page; the 6.5" slot
      then reports "Using 6.9" Display" and needs nothing. The version page
      offers only 6.5", whose dimensions our 1320 × 2868 files fail
- [x] Age rating 4+, category Sports — on Play the IARC questionnaire returns
      ESRB Everyone / PEGI 3 / ClassInd All ages; on the App Store the
      calculated rating is 4+ across 172 countries, with the age category set
      to **Not Applicable** rather than any override
- [x] **First release: upload the `.aab` by hand.** `eas submit` cannot do it.
      The Google Play Developer API refuses to publish to a package that has
      never had a release, so the very first bundle went through the Play
      Console UI. It went to **Closed testing**, not Internal, for the reason
      under "Where each store stands"
- [x] `eas submit --platform ios` — the binary is on App Store Connect. This
      needs `ascAppId`, `appleTeamId` and the three `ascApiKey*` fields in
      `eas.json`; the `EXPO_ASC_*` environment variables cover builds but not
      submissions
- [ ] Google Play service account created and its JSON key wired into
      `eas.json`'s `submit.production.android.serviceAccountKeyPath` — needed
      for every release _after_ the first, not for the first
- [ ] `eas submit --platform android` for subsequent releases

## Where each store stands

|           | Google Play                 | App Store                   |
| --------- | --------------------------- | --------------------------- |
| App id    | `4976185065492171480`       | `6807263224`                |
| State     | closed testing only         | **live since 2026-09-08**   |
| Build     | 1.0.0 (7), 08-30            | 1.0 build 7, from `cfdb2b0` |
| Track     | Closed testing — Alpha      | production, released        |
| Countries | Jordan                      | Jordan                      |
| Public?   | no — production access held | yes, anyone in Jordan       |

**The App Store app is live and has been for weeks.** Apple reports version 1.0
`READY_FOR_SALE`, and the public storefront serves it at
`https://apps.apple.com/jo/app/professional-of-badminton/id6807263224` — free,
minimum iOS 16.4, released 2026-09-08. This row previously read "waiting for
review" and stayed that way for a month, which left everyone believing the
product had not shipped when half of it had. Check Apple's own record, not this
file, before repeating the claim: `GET /v1/apps/6807263224/appStoreVersions`
with the App Store Connect key, or the public
`itunes.apple.com/lookup?id=6807263224&country=jo`.

### The App Store rejection, 2026-09-02

Submission `ca1b92ce-f6e7-48c1-96ed-ecd0d5bedb2f` (iOS 1.0, build 4) came back
**Guideline 2.1 — Information Needed — New App Submission**. Nothing in the
build is wrong and nothing was cited against it: this is the questionnaire Apple
sends a developer account with no review history. It asks for six things, by
reply in Resolution Center _and_ in the Notes field of App Review Information.

Items 2 to 6 — purpose and audience, how to reach the main features, the
external services, regional differences, regulated industry and third-party
material — are answered in the Notes field, saved 2026-09-04. The answer also
states plainly what the reviewer would otherwise have to guess at: there is no
payment processor and no in-app purchase (money is settled in person, a CliQ
transfer happens in the player's own banking app), there is no AI service, and
there is **no user-generated content**, so the reporting and blocking mechanism
Apple asks about does not apply. Announcements are the coach's; the one thing a
player uploads is a payment screenshot only the coach sees.

Item 1, the screen recording, was captured on a physical iPhone on 2026-09-04
and runs 1:54: launch, registration with the six digit code, sign in, the
sessions list, a session opened and reserved with the three payment options
visible, My bookings, News, Profile, and account deletion — ending on a failed
sign-in with the deleted address, which shows the deletion took effect. It is
attached both to the Resolution Center reply and to the version's Attachment
field.

**The first take had to be thrown away, for a reason worth keeping.** It showed
the player's name in Arabic although it had been typed in Latin. Nothing
transliterates: `handle_new_user` fires only on `auth.users` INSERT, and
re-submitting the signup form for an address that already exists but is
unconfirmed does not insert — GoTrue only resends the code. The profile
therefore kept the names from the _first_ attempt twenty minutes earlier and
silently discarded the ones typed on camera. A player who typos a name,
resubmits before confirming, and is stuck with the typo hits the same bug; it
belongs in 1.0.1, not in this submission. The second take used an address whose
account had been deleted, so the trigger ran fresh and the name was right.

Also seen in the first take and still unfixed: the confirmation screen's poll
signs in while the account is unconfirmed and renders **"Email or password is
wrong."** in red underneath, which is a sign-in string on a screen that is not
sign-in.

The Notes field also discloses that the coach has an administrator role in the
same app and offers credentials on request. If a reviewer asks, an admin
account has to be made in `pob-prod` by hand, the same way the player one was.

**Prod is no longer "exactly one account, and it is not a player".** Alongside
the review account there is an unconfirmed `yousefalkhatibss1@gmail.com` from
09-02 and two anonymised `Deleted player` profiles from the two recording
takes. The anonymised rows are the deletion flow working as designed; the
unconfirmed one is leftover and can go.

### The second App Store rejection, 2026-09-05 — this one is about the app

The reply above worked: Apple accepted the six answers and reviewed the build.
It then rejected it on the design, which no amount of further explaining moves.

> **Guideline 5.1.1(v) — Legal, Privacy, Data Collection and Storage.** The app
> requires users to register or log in to access features that are not account
> based… Revise the app to let users freely access the app's features that are
> not account based.
>
> Reviewed on iPad Air 11-inch (M3), version 1.0 (4).

Same submission id, so this is round two of one submission rather than a new
one. The objection is the sign-in wall itself: the sessions list is a catalogue
of what the academy runs, and Apple does not accept a catalogue behind
registration. Reserving, bookings, credits and deletion are account based and
may stay where they are.

**Fixed by building the browse path, not by arguing.** 5.1.1(v) is one of the
guidelines Apple applies most rigidly, and "it is a members-only academy app"
is the argument it is most used to refusing — the round-one message even nudged
at 3.2, which is Apple suggesting custom or unlisted distribution for apps of
exactly this shape. So the app changed instead. BUILD-SPEC 14.1a and section
7.3's amendment carry the detail; in short:

- A third button on 14.1, _Browse sessions_, into a read-only copy of the 5 day
  schedule and one session detail screen. No attendee list at any level, no
  custom rate, no booking. Reserving is a push to Sign in.
- `20260905123428_public_session_browse.sql` grants the anonymous role active
  venues, the same today..today+4 window a player sees, and a windowed
  occupancy view. Nothing else, and `supabase/tests/anonymous.test.ts` proves
  both halves — what it may now read, and the twenty-odd tables and four views
  it still may not.

This needs a new build and a resubmit; it is not a metadata change. The demo
account was verified working against `pob-prod` while diagnosing, so nothing
about sign-in needs touching.

#### What was done, 2026-09-05

- **Migration applied to `pob-prod` first**, before the build was submitted,
  per the rule at the top of this checklist. It went through the management
  API, which stamps its own version, so the repository's copy was renamed to
  the version it assigned — `20260905123428_public_session_browse.sql`. This is
  the same drift `align_migration_versions` had to clean up in the first pass,
  handled at the time instead of afterwards: `supabase migration list --linked`
  now shows all 45 migrations agreeing local to remote, nothing pending either
  side.
- **The boundary was verified against prod, not only locally.** As the
  anonymous key: `venues` 2 rows, `session_instances` 8 rows spanning exactly
  2026-09-05..09-09 and nothing either side, `v_public_session_occupancy` 8
  rows. `profiles`, `bookings`, `waitlist_entries`, `payment_proofs`,
  `balance_entries`, `player_subscriptions`, `credit_transactions`,
  `announcements`, `device_tokens`, `audit_log` and `packages` all 0 rows;
  `v_session_occupancy` and `v_session_financials` both 401 / SQLSTATE 42501;
  `get_session_attendees` 401. The app's own embedded select
  (`venues!inner(...)`) was run as anon too, because an inner join under RLS is
  the thing most likely to pass a test and return nothing in production. It
  returns all 8 with the venue populated in both languages.
- **iOS build 5**, from commit `0f5e7b5` on branch `guest-browse-5-1-1`, EAS
  build `4197cd98-abac-46b9-8524-ad545e2493f1`. Uploaded to App Store Connect.

#### Then the client widened it, 2026-09-05

Build 5 answered the guideline with a single browse screen reached from the
welcome screen. The client's verdict on seeing it: the News tab was empty, and
what he wanted was not a browse screen but a mode — _Enter as guest_ opening
the app proper, "all the tabs just with limitations and places asking for sign
in where needed". BUILD-SPEC 14.1a is rewritten to that, and it is what
shipped as build 7.

- **All four tabs**, in 14.0's order with 14.0's icons. Schedule is 14.6 and
  14.7 without the booked chip, the custom rate, the attendee section or a way
  to reserve. News is 14.11 in full. My bookings and Profile hold what a guest
  can have — nothing, and the language switch — and each offers both ways to
  get an account.
- **A second migration**, `v_public_announcements`: the undeleted notices
  without their author. A view and not a policy on `announcements`, because RLS
  is row level and a policy would have left `author_id` selectable by anon.
- **The notices are now public.** Anyone holding the publishable key — which is
  every copy of the app — can read them without an account. That is the direct
  cost of the News tab working in guest mode, it is the client's decision, and
  it is recorded as one here, in the migration, and in 7.3.

**Two defects caught by reading rather than running, both before submission.**

_My bookings and Profile had the wrong header._ They were bare tab screens, and
a bare tab screen gets the bottom-tab navigator's default header — with a drawn
title, on a bar this app deliberately keeps empty, on two tabs out of four. Every
other tab in the app, player and admin alike, wraps its content in a stack and
hides the navigator's own. Worse in Arabic, where `ScreenHeader` exists because
a control hosted in the native bar stops receiving taps under forced RTL. Build
6 was cancelled over it and rebuilt as 7.

_Sign-in from inside the guest tabs was unproven._ Every prompt a guest can
reach calls `navigate('SignIn')` from within the tab tree, where that route
does not exist; it works only because React Navigation walks up to the stack
above. Runtime behaviour, invisible to the type checker, and invisible to every
unit test here because they all mock the navigation prop — so if it were wrong,
every sign-in button in guest mode would have been inert with nothing to show
for it. `src/app/__tests__/useGuestSignIn.test.tsx` now builds the real nesting
out of real navigators and presses the button.

**iOS build 7**, from branch `guest-browse-5-1-1`, EAS build
`e899aa77-7989-4aa0-bd13-03809aab47ce`, uploaded to App Store Connect. Build 5
is superseded and build 6 was cancelled.

**Resubmitted 2026-09-05.** Reply posted in Resolution Center (the fourth
message on submission `ca1b92ce`) describing guest mode, then the version sent
back: `WAITING_FOR_REVIEW`, build 7 attached, item `READY_FOR_REVIEW`.

The resubmit button on the submission page is **disabled** after a rejection
and stays that way however much you edit. What enables it is **Update Review**
on the version page, which marks the version _Ready for Review_ and routes back
to the submission — only then does _Resubmit to App Review_ become clickable.
Two pages, in that order, and the first one gives no hint that it is the gate.

**Two traps found doing it.**

`eas submit --non-interactive` fails with "You need to specify the archive
source" — the flag it wants is `--id <build-id>` or `--latest`. Interactively
it asks; non-interactively it will not guess.

**Do not grep a Hermes bundle to check a string shipped.** `main.jsbundle` is
bytecode, and a plain `grep -F` finds nothing — not the new strings and not
`welcome-sign-in` either, which has been in the app since phase 2. That looks
exactly like a build that missed the change. Use `strings -a` for ASCII, and
search the UTF-8 text encoded as **UTF-16LE** for Arabic, which is how Hermes
stores non-ASCII. Checked that way, build 5 carries `welcome-browse`,
`BrowseSchedule`, `BrowseSessionDetail`, `browse-session-card`,
`v_public_session_occupancy` and both Arabic strings.

**Play is not blocked on Google, it is blocked on testers.** This is a Personal
developer account, and Google requires twelve testers opted in to a _closed_
test for fourteen continuous days before it will grant production access.
Internal testing does not count toward that clock, which is why the first
release went to Closed testing instead — the checklist above originally said
Internal.

**That clock has now run.** On 2026-09-05 the console said
`0 testers currently opted-in`, with one address on the email list
(`yo.khatib@gmail.com`) — list membership is not opt-in, and Google counts only
the people who open the opt-in link and accept. By 2026-10-03 the list holds 14
and the console reports **12 opted in**, with all three gates green: a
published closed release, twelve testers, and fourteen days with them. The
Alpha release has been live since 09-01 throughout, version 1.0.0 (7).

### Applied for production access, 2026-10-03

Submitted 15:35 via **Apply for production** on the dashboard. The console now
shows "We have your application for production access… usually takes 7 days or
less", and the Apply button is gone — confirmed across a reload. Google emails
the account owner with the verdict.

The form is three steps and seven answers, none of which can be edited after
sending, and a rejected application has to wait before it can be made again.
What was claimed, so a later reader can check it against reality: testers were
friends and family, recruitment was _difficult_, most registered and browsed
but few reserved, feedback came informally over WhatsApp and in person and
raised nothing blocking. Readiness rests on CI running typecheck, lint and 1328
tests per push, the RLS boundary verified against prod signed in and anonymous,
physical-device smoke tests, and a thirty-plus day test with no blocking report.

**One claim was pulled before sending, and the reason outlives the form.** The
draft said guest mode was added during the test. It was — on iOS. The newest
Android build is still version code 7, commit `dcb3203`, 2026-08-30, nine
commits behind and with no guest mode in it. Google has no equivalent of
Apple's 5.1.1(v), so vc7 is a legitimate app and the application stands without
the claim; but a reviewer installing the Android build would not have found the
feature the form described. The email fix is a different matter and was claimed
honestly: it was server side, so the tested build received it with no update.

#### Refused, 2026-10-06

> **Your app requires more testing to access Google Play production.** We
> reviewed your application, and determined that your app requires more testing
> before you can access production. Reviewed 03:53.

The three gates now read: closed release ✓, twelve testers ✓, and **"run your
closed test with at least 12 testers for 14 more days starting from the review
date"**. The clock restarted on the review, not on the original test, so the
earliest reapplication is about 2026-10-20. There is no appeal and no partial
credit for the thirty days already served.

**Open testing is not a way round it.** It is the obvious idea — a public track
that is not production — and the console refuses it in the same breath: "Open
testing is available when you have production access." Every public Play
channel sits behind the one gate. Closed testing is the only distribution Play
offers until then, and it is not capped at twelve: twelve is Google's minimum,
so the email list is the place to put every Android player the academy has.

**The likely cause is the engagement answer, and it was true when written.**
The form was told most testers registered and browsed but few reserved, which
is what the client reported. Google is looking for evidence the app was really
used, and "signed up and looked around" is a weak signal however honestly it is
phrased. The remedy is usage, not wording: fourteen days of players actually
reserving sessions gives the next application something different to say.

**Granted access is not a release.** Promoting today would ship an August build
to the public while iOS ships September's. A fresh Android build off the
current branch belongs between the verdict and the promotion.

The opt-in link, from the track's Testers tab:
`https://play.google.com/apps/testing/jo.professionalofbadminton.app`. A tester
must open it while signed into the Google account that Play uses on the phone
he will test on, accept, and then install from Play — a sideload registers
nothing. Recruit more than twelve: the twelve must stay opted in continuously,
and since 2026 Google also checks they used the app.

**The App Store release is deliberately manual.** Apple approving the version
will not put it on sale; the release has to be triggered by hand, so approval
and launch are two separate decisions rather than one.

Both stores are restricted to Jordan. On the App Store that is not only a match
for the academy: distributing in the EU requires a Digital Services Act trader
status that this account has not provided, and Apple removes apps that lack it.
Expanding beyond Jordan means providing it first.

## iOS signing

EAS could not create the signing identity. `eas build --non-interactive` stops
at "Distribution Certificate is not validated for non-interactive builds", and
`eas credentials` offers no non-interactive mode to do it beforehand. The
identity was therefore created directly against the App Store Connect API with
an Admin key, and `production.ios.credentialsSource` is set to `local`.

| Thing                    | Value                                                       |
| ------------------------ | ----------------------------------------------------------- |
| Apple team               | `LBSMYS2R74`                                                |
| Distribution certificate | `U23SVFH3BF`, expires 2027-09-01                            |
| API key                  | `HFDB23UW4R`, issuer `01e40122-f36a-4e0e-9919-9ef91fce3314` |
| Key file                 | `~/.appstoreconnect/AuthKey_HFDB23UW4R.p8`                  |
| Signing files            | `~/.appstoreconnect/pob/`                                   |

Everything secret lives outside the repository. `credentials.json` names those
files and carries the `.p12` password, so it is gitignored alongside the
existing `*.p12` and `*.mobileprovision` rules. `eas.json`'s `ascApiKeyPath` is
an absolute path, which makes that one line machine-specific: another machine
needs its own copy of the key, because Apple lets a key be downloaded once.

`credentialsSource` is set under `production.ios` rather than on the profile
itself, and the nesting matters. One level higher it would apply to Android
too, and the next Android build would look for a local keystore instead of the
EAS-managed one that signed version code 7.

**Export the `.p12` with `-legacy`.** OpenSSL 3 defaults to PBES2 / PBKDF2 /
AES-256-CBC, which macOS's keychain cannot import; the build dies 42 seconds in
at "Prepare credentials" having reported the correct fingerprint and common
name moments earlier, which makes it look like anything but an encoding
problem. `openssl pkcs12 -export -legacy` writes the RC2-40 and 3DES form the
keychain expects.

## Play listing assets

`store/play-assets/` holds the two things Play Console asks for that are not
screenshots:

| File                     | Size       | Where it goes               |
| ------------------------ | ---------- | --------------------------- |
| `feature-graphic.en.png` | 1024 × 500 | Main store listing, English |
| `feature-graphic.ar.png` | 1024 × 500 | Main store listing, Arabic  |
| `listing-icon-512.png`   | 512 × 512  | App icon on the listing     |

Both feature graphics are flat PNG with no alpha, which is what Play requires.
They are the app's own palette — `#111111` ground, `#A8D5BA` accent — with the
brand mark from `assets/brand/pob-mark-transparent.svg` and the tagline from
`listing.en.md` / `listing.ar.md`. The Arabic one mirrors the layout and not the
mark: a logo does not flip.

Play localises the feature graphic per listing language, so upload each under
its own locale rather than picking one.

The source HTML is not kept — these are rendered artefacts. To change them,
rebuild from the same palette and re-export at exactly 1024 × 500.

## EAS environment variables

The `production` build profile reads its values from the EAS environment named
`production` rather than from a committed `.env`, so a prod URL and key are
never in the repository.

`eas-cli` is not a dependency of this project and is not installed globally —
run it as `npx eas-cli@latest ...`. (`npx eas` fails: the package is `eas-cli`,
the binary is `eas`.) Authentication is the `~/.expo/state.json` session from
`eas login`.

Set each once:

```
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL      --value https://<prod-ref>.supabase.co
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <prod anon key>
eas env:create --environment production --name EXPO_PUBLIC_WHATSAPP_NUMBER   --value 962792841696
eas env:create --environment production --name EXPO_PUBLIC_CLIQ_ALIAS        --value prof2023
eas env:create --environment production --name EXPO_PUBLIC_CLIQ_ACCOUNT_NAME --value "MOHAMMAD YOUSEF A. ABUDABBOUR"
eas env:create --environment production --name EXPO_PUBLIC_SENTRY_DSN        --value https://c7a505e6cebe3ad2eb884d328d7a5bb2@o4511987203112960.ingest.de.sentry.io/4511987208749136
eas env:create --environment production --name EXPO_PUBLIC_EAS_PROJECT_ID    --value <the EAS project id>
eas env:create --environment production --name EXPO_PUBLIC_PASSWORD_RESET_URL --value https://professionalofbadminton.com/reset-password/
```

To **change** one that already exists, `env:create` is the wrong verb and
`env:update` is deprecated — use `env:set`, which creates or updates:

```
npx eas-cli@latest env:set --environment production \
  --name EXPO_PUBLIC_PASSWORD_RESET_URL \
  --value https://professionalofbadminton.com/reset-password/ \
  --type string --visibility plaintext --non-interactive
```

Without `--non-interactive` it prompts; note that `env:list` rejects that flag
even though `env:set` requires it.

`EXPO_PUBLIC_*` values are inlined into the JavaScript bundle and are readable
by anyone with the app, which is correct for all six: the anon key is public by
design and Row Level Security is the boundary (section 7). The service role key
is never among them — it exists only as an Edge Function secret (2.5).

## The production sender

`professionalofbadminton.com` is verified in Resend (region `eu-west-1`), so
confirmation and password reset mail can go out as
`noreply@professionalofbadminton.com` rather than from Resend's shared
`onboarding@resend.dev`, which only ever delivered to the Resend account's own
address. DKIM, the `rsend` and `send` return-path CNAMEs and a `p=none` DMARC
record all live in Namecheap's Advanced DNS for the domain.

Local Supabase reads that address from `.env`'s `SMTP_SENDER`, via
`[auth.email.smtp]` in `supabase/config.toml`. **A hosted project does not read
that file** — `pob-prod` had to be told the same thing by hand, in the Supabase
dashboard under Authentication → SMTP Settings. That is now done; the values
below are what it holds:

| Field       | Value                                 |
| ----------- | ------------------------------------- |
| Host        | `smtp.resend.com`                     |
| Port        | `465`                                 |
| Username    | `resend`                              |
| Password    | a Resend API key with Sending access  |
| Sender      | `noreply@professionalofbadminton.com` |
| Sender name | `Professional of Badminton`           |

Port 465 rather than 587 for the reason `supabase/config.toml` records: many
ISPs drop outbound 587, which surfaces as GoTrue hanging and answering
`/signup` with a 504 instead of refusing the connection.

Do **not** configure a tracking subdomain in Resend. It rewrites every link
through a redirector, and corporate mail scanners follow rewritten links
automatically — which would spend a one-time confirmation or reset token
before the player ever taps it.

## Sentry source maps

Three more variables, needed only so a crash report shows a line of TypeScript
rather than a line of minified bundle. `expo config` warns about the first two
until they exist; the warning is harmless and the build succeeds without them.

The Sentry organization and project both exist now, created during deployment:
org `professional-of-badminton`, project `professional-of-badminton`, platform
React Native, EU region — so the DSN is on `ingest.de.sentry.io`, which puts
crash data in the same jurisdiction as `pob-prod` in Frankfurt.

```
eas env:create --environment production --name SENTRY_ORG          --value professional-of-badminton
eas env:create --environment production --name SENTRY_PROJECT      --value professional-of-badminton
eas env:create --environment production --name SENTRY_AUTH_TOKEN   --value <token> --type secret --visibility secret
```

All three are set, and `SENTRY_DISABLE_AUTO_UPLOAD` has been deleted from the
production environment, so source map upload is live.

`SENTRY_AUTH_TOKEN` is the one that cannot be recovered later: Sentry shows an
organization token's value once, on the page that creates it, and never again.
If it ever needs replacing, create a new one at Settings > Organization Tokens
(the only scope on offer is `org:ci`, which is exactly source map upload and
release creation), copy the value at that moment, and revoke the old one.

**Order matters, and getting it wrong fails the build rather than degrading
it.** `SENTRY_DISABLE_AUTO_UPLOAD=true` must be present on the production
environment whenever `SENTRY_AUTH_TOKEN` is absent. Sentry's Gradle plugin does
not warn when `sentry-cli` has no organization to upload to — it exits non-zero
and takes `eas build` down with it, which is what OPEN-ITEMS.md records finding
the hard way. If the token is ever revoked without a replacement, put the flag
back before building.

`SENTRY_AUTH_TOKEN` is a build-time secret rather than a public variable: it can
upload artefacts to the Sentry project and must never be an `EXPO_PUBLIC_*`
value, because those are inlined into the bundle.

`EXPO_PUBLIC_SENTRY_DSN` is different and _is_ public — a DSN can only accept
events, and it has to be in the bundle for the app to send one.
