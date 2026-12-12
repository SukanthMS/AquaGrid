# AquaGrid Deployment Guide

## Production Environment Variables

Configure these environment variables on your production server (never commit `.env`):

- `NODE_ENV=production`
- `PORT=5000`
- `CLIENT_URL=https://app.yourdomain.com`
- `MONGODB_URI=mongodb+srv://...` (Use a MongoDB replica set / Atlas cluster to enable multi-document Mongoose transactions)
- `JWT_ACCESS_SECRET` (random >= 32 characters)
- `JWT_REFRESH_SECRET` (random >= 32 characters)
- `COOKIE_SECURE=true` (when served over HTTPS)
- `MAX_FILE_SIZE_MB=5`

## Build & Run

1. Build the frontend bundle:
   ```bash
   npm run build
   ```
   Serve `client/dist` via Nginx/CDN/reverse proxy, forwarding `/api`, `/uploads`, and `/socket.io` (with WebSocket upgrade headers) to the Node.js server (`http://127.0.0.1:5000`).

2. Start the backend server:
   ```bash
   npm start
   ```

## Security Checklist

- Use HTTPS in production with `COOKIE_SECURE=true`.
- Persist `server/uploads` on durable storage or object storage if deploying across multiple containers.
- Rotate `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` securely via your secret manager.
- Run MongoDB with authentication enabled and restrict network access to the application host.
