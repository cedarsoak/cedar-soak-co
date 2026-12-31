# Deployment — Cedar Soak Sandbox / Preview Workflow

Approved by Nick, 2026-12-31. Standing rule for all Cedar Soak site changes.

## The rule

**Branch → Vercel preview → test → Nick approval → merge to `main` (live).**

Production (`main` → cedarsoak.co) is never the test bench. No direct pushes to `main`
for features, copy, emails, surveys, admin, or pricing. The only exception is a
production-breaking emergency fix, and even then: smallest possible change, verify
in production immediately, report what shipped.

## How it works

1. **Branch** off current `main`: `feat/<slug>`, `fix/<slug>`, or `sandbox/<slug>`.
   Never build on a stale local clone — check `main` head first; other work may have landed.
2. **Push the branch.** Vercel (project `cedar-soak-co`, Git-linked to
   `cedarsoak/cedar-soak-co`) automatically builds a **preview deployment** for every
   non-`main` branch push. Preview URL pattern:
   `cedar-soak-co-git-<branch>-cedarsoaks-projects.vercel.app` (plus a unique per-deployment URL).
3. **Preview access:** SSO deployment protection is ON for everything except custom
   domains. Preview URLs require being logged into Vercel (cedarsoak account).
   Customers cannot see previews. If a preview link shows a Vercel login, that's expected.
4. **Test on the preview, not production:**
   - Pages/forms: load them, submit with test data only (marked TEST), check admin.
   - Emails: send tests only to cedarsoak@gmail.com. Never to a customer pre-approval.
   - Crons/automations: preview does not run production crons; verify endpoint logic
     and dedupe in code, enable scheduling only after merge approval.
   - Data caution: preview may share production env vars/database unless Preview-scoped
     env vars are set in Vercel. Assume writes can touch real data — use TEST-marked
     records, never real customer records, and clean up test rows.
5. **Nick inspection:** send Nick the preview URL + what to check. His explicit
   approval ("ship it" / "merge") is required. A chat "Okay" alone is not approval
   for customer-facing sends; confirm in plain words when ambiguous.
6. **Merge to `main`** only after approval. Then verify the production deployment
   for that exact commit is READY and check the changed page/feature in production
   before reporting it live. Committed ≠ deployed ≠ verified.
7. **Clean up:** delete the branch after merge; trash/close test artifacts.

## Guardrails learned 2026-12-31

- A test link sent before deploy = 404 for Nick. Deploy preview first, click the
  exact link yourself, then send it.
- Email header/design changes get a test to cedarsoak@gmail.com and Nick's eyes
  before any customer send (black-on-espresso logo, off-center header).
- Survey/form submits must be proven end-to-end (submit → stored → visible in admin)
  on preview or with a TEST record before a customer ever gets the link.
- Keep customer-send switches (cron schedules in `vercel.json`, automation toggles)
  OFF until Nick approves that specific send.

## Proof (2026-12-31)

- Vercel project `cedar-soak-co` (`prj_NRihPZC7ceyJvQI4pBSRwQsLaaOK`), team
  `cedarsoaks-projects`, Git-linked; `main` deployments are production/READY.
- Test branch `sandbox/preview-workflow-test` carries `DEPLOYMENT.md` (this workflow)
  as the trivial change; its preview deployment is the proof. Not merged to `main`
  pending Nick approval, per the rule itself.
