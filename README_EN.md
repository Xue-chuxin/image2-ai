# Image2 AI Image Generation System

[中文文档](README.md) · [Live demo](https://www.zaotutai.com/) · [FAQ](docs/faq.md) · [Contributing](CONTRIBUTING.md)

Image2 AI is an open-source, self-hostable AI image generation WebUI for Chinese users. It includes a prompt library, DeepSeek prompt polishing, OpenAI-compatible image providers, generation history, credit accounting, admin settings, local image storage, and Docker Compose deployment.

![Image2 AI open-source preview](public/readme/image2-ai-readme-1280x640.png)

## Why This Project

- Built for Chinese AI image generation workflows and prompt management.
- Ships with a lightweight product-style WebUI instead of a bare admin panel.
- Supports Docker Compose deployment with PostgreSQL and local persistent storage.
- Keeps third-party API keys on the server side through environment variables or encrypted admin settings.
- Provides a practical foundation for learning, self-hosting, and secondary development.

## Feature Highlights

- Prompt library with categories, tags, detail pages, copy actions, and favorite relationships.
- DeepSeek prompt polishing API for turning rough Chinese ideas into better image prompts.
- Image generation workspace with aspect ratio, quality, quantity, reference image upload, and task creation.
- Provider abstraction with OpenAI official and OpenAI-compatible image channels.
- Experimental `chatgpt_web` provider placeholder, disabled by default when not configured.
- User login, admin login, signed session cookies, and basic permission separation.
- Credit account, credit ledger, generation charge flow, recharge orders, and payment model foundation.
- Admin console for health checks, system settings, users, tasks, images, uploads, and billing.
- StorageService with local storage as the current production implementation.
- Docker Compose files for the web service and PostgreSQL.

## Quick Start With Docker Compose

```bash
cp .env.example .env.production
docker compose --env-file .env.production up -d --build
```

Before production use, update `.env.production` with your database password, authentication secrets, admin account, public site URL, and model API keys.

Required examples:

```env
POSTGRES_DB="image2_app"
POSTGRES_USER="image2_app"
POSTGRES_PASSWORD="replace-with-a-strong-database-password"
DATABASE_URL="postgresql://image2_app:replace-with-a-strong-database-password@postgres:5432/image2_app"
APP_PORT="3000"
NEXT_PUBLIC_SITE_URL="https://your-domain.com"
AUTH_SECRET="replace-with-at-least-32-random-characters"
SETTINGS_ENCRYPTION_KEY="replace-with-at-least-32-random-characters"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="replace-with-a-strong-password"
```

For the official OpenAI image provider, the legacy environment-variable configuration is:

```env
OPENAI_API_KEY="<your-openai-api-key>"
OPENAI_IMAGE_MODEL="<your-image-model>"
DEFAULT_GENERATION_PROVIDER="openai"
```

These variables work together as follows:

- `OPENAI_API_KEY` provides the API key for the legacy/default OpenAI channel.
- `OPENAI_IMAGE_MODEL` selects the image model used by that channel.
- `DEFAULT_GENERATION_PROVIDER="openai"` selects the OpenAI image-generation provider.

### OpenAI-compatible providers

For an OpenAI-compatible relay or third-party provider, create an OpenAI-compatible channel in the **Admin Settings**. Configure the channel's API key, model, and Base URL there. For example:

```text
Base URL: https://<provider-host>/v1
Model: <your-image-model>
API Key: <your-provider-api-key>
```

The Base URL should point to the provider's OpenAI-compatible API root. The official OpenAI default is:

```text
https://api.openai.com/v1
```

When at least one OpenAI-compatible channel is saved, the application uses those saved channels (in priority order) instead of the legacy `OPENAI_API_KEY` / `OPENAI_IMAGE_MODEL` fallback configuration. When no compatible channels are saved, the application falls back to the legacy OpenAI configuration shown above.

### Configuration priority

For settings that support both Admin Settings and environment variables, a saved value in **Admin Settings** takes priority over the corresponding environment variable. Environment variables are used as fallbacks when no saved admin value is available. OpenAI-compatible channel details are stored as channel configuration in Admin Settings; the legacy environment variables are used when no compatible channel configuration is saved.

Keep API keys and other provider credentials on the server side. The frontend should call this application's own API and should **not** call OpenAI or another third-party model endpoint directly. Never expose a real API key in `README.md`, `README_EN.md`, `.env.example`, frontend code, or committed configuration.

The `chatgpt_web` provider is an experimental placeholder intended for local or internal testing. It is disabled by default when not configured and is **not recommended as a production default**.

For DeepSeek prompt polishing:

```env
DEEPSEEK_BASE_URL="https://api.deepseek.com"
DEEPSEEK_MODEL="deepseek-chat"
DEEPSEEK_API_KEY=""
```

## Local Development

```bash
npm ci
cp .env.example .env.local
npm run prisma:generate
npm run db:migrate
npm run dev
```

The default local URL is:

```text
http://127.0.0.1:3000
```

If port `3000` is already in use:

```bash
npm run dev -- --port 3001
```

## Tech Stack

- Next.js 15
- React 19
- TypeScript
- Tailwind CSS
- TDesign React
- Prisma
- PostgreSQL
- DeepSeek API
- OpenAI image API
- Docker / Docker Compose

## Security Notes

- Do not expose API keys in frontend code.
- Store third-party API keys through environment variables or encrypted admin settings.
- Save uploaded images, generated images, and payment proof files through StorageService.
- Do not commit `.env.local`, `.env.production`, cookies, tokens, browser profiles, or real payment secrets.
- Report security issues privately according to [SECURITY.md](SECURITY.md).

## Project Status

The project is actively iterated and currently works best as a Chinese AI image generation product foundation for learning, validation, self-hosting, and secondary development.

Object storage SDKs, queue systems, CDN integration, full membership commercialization, and more advanced operations tooling are future extension areas.

## License

MIT. See [LICENSE](LICENSE).
