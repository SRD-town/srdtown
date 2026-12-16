---
"@kithtown/worker": minor
---

Email-and-password sign-in in `createAuth` (`password: { site, mail }`): create account, sign in, forgot and reset password, confirm email and change password, each rate-limited per caller and per address. Passwords are PBKDF2-SHA-256 with a salt per account; reset and confirm links work once and are kept only as hashes; a reset closes every session. Its tables come from `PASSWORD_SIGN_IN_SQL` (or `passwordSignInSql(accounts)`), and `cloudflareMailer` sends the emails through Cloudflare Email Sending. Pass the Worker's `ctx` to `handle(request, ctx)` so forgot-password emails after answering. An account with no Discord id is `account:<id>` to the rooms, and `Identity.emailVerified` says whether its address is confirmed. Rate limits count an IPv6 caller by its /64 and never lock an address out.
