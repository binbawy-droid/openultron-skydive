# Cloud-first deployment

OpenUltron Skydive is designed as two cooperating pieces:

```text
Windows Tauri desktop client
        │ HTTPS / streaming HTTP
        ▼
Hosted Ultron API
        │
        ▼
Cloud model provider or an OpenAI-compatible GPU endpoint
```

The desktop client keeps microphone, camera, screen-sharing, computer-control,
and emergency-stop permissions on the user's machine. Provider keys stay on the
server. The desktop app should never contain a provider secret.

## Local cloud-mode development

1. Copy `.env.example` to `.env`.
2. Add one provider key locally, or configure the server to use an
   OpenAI-compatible endpoint.
3. Start the API with the cloud engine:

```powershell
uv run ultron serve --host 127.0.0.1 --port 8000 --engine cloud --model gpt-4o-mini
```

4. Start the desktop client with `Start Ultron.cmd`.

The exact model ID is intentionally an environment/deployment choice. The
repository does not assume that a particular provider or model will remain
available.

## Render deployment

`render.yaml` is a starter blueprint for a hosted FastAPI service. It expects:

- `OPENJARVIS_API_KEY` to protect the public API;
- one provider key such as `OPENAI_API_KEY`;
- `OPENJARVIS_HOME` for runtime state;
- a cloud model in the service command.

Set secrets in Render's environment-variable UI. Do not commit them to the
repository or place them in a desktop build.

The free Render filesystem is ephemeral. Use a managed database/object store
before relying on durable conversations, accounts, files, or billing state.

## Desktop connection

The Tauri client can use a remote API URL through its existing API settings.
The production client should use an HTTPS URL, send the API key through the
client's secure settings flow, and keep the emergency stop local so it still
works if the cloud service becomes unreachable.

## Production checklist

- Add user authentication and per-user authorization before public launch.
- Add request quotas and provider spend limits.
- Store conversations and files in managed services, not the container disk.
- Keep camera and screen capture opt-in and visibly indicated.
- Require confirmation for sending, deleting, purchasing, installing, and
  security-setting actions.
- Add privacy, terms, abuse reporting, and model-provider disclosures.
- Build signed Windows installers and publish checksums.
