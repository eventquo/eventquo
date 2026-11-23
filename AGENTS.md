# Architecture rules

- Scope authentication website branding under `.auth-theme` and use the shared Button auth variant so website styling cannot override organization themes or other application pages.
- Initialize HeyCatch statically at module scope in the client entry point; use auth lifecycle callbacks for identity and authoritative backend handlers for business outcomes to avoid duplicate autocapture events.
- Shared avatar images use centered object-cover cropping to preserve photo proportions within fixed-size avatars.
- Twilio settings and voice requests use the shared session-aware invoker and signing-key JWT verifier; refresh once only on authentication rejection so provider writes are not replayed.