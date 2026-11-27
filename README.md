# SmartHire Agent

SmartHire Agent is a Next.js App Router frontend for an AI-assisted recruitment platform. The landing page includes employer and applicant sections, sample roles, and an interactive FAQ.

## Local development

```sh
npm install
npm run dev
```

Open http://localhost:3000. Job cards contain fictional demonstration listings. Account and portal routes display coming-soon notices.

## Run with Docker

Start Docker Desktop in Linux container mode, then run these commands from the project root.

```powershell
docker build -t smarthire .
docker run --rm -p 127.0.0.1:3001:3000 smarthire
```

Open http://localhost:3001. Press Ctrl+C to stop the container. Rebuild the image after making source changes.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```

The three office images in `public/images/landing` are original generated images optimized as WebP. The Supabase environment variables in `.env.example` are reserved for future integration and can be left blank.