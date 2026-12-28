# OpenUltron Skydive production readiness

This is a forked, cloud-first Windows assistant project. Preserve upstream attribution and license obligations. Treat computer-control capabilities as high-risk.

## Release gates
- [ ] Python 3.11–3.13 dependency sync is reproducible from uv.lock.
- [ ] Unit/integration tests pass; packaging and Windows smoke tests are run on Windows runners.
- [ ] Hosted provider credentials stay in deployment secrets and are never embedded in the desktop app.
- [ ] Microphone, camera, screen capture, browser control and desktop actions require visible, revocable permissions.
- [ ] Emergency stop, allowlists, confirmation and action audit logs are tested.
- [ ] Prompt injection and malicious content cannot bypass tool permissions.
- [ ] Network endpoints bind safely, authenticate callers and validate all inputs.
- [ ] Telemetry is opt-in/minimized; local data export and deletion are documented.
- [ ] Model-provider timeouts, cost ceilings, retry bounds and fallback behavior are tested.
- [ ] Signed artifacts, release provenance, monitoring, rollback and incident procedures are documented.

Do not add automatic arbitrary computer-control or production deployment behavior through CI.