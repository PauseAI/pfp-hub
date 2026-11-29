import type { NextConfig } from 'next'

// The prototype is a static export (README): `next build` writes every page into `out/`, and
// GitHub Pages serves that folder below the name of the repository that holds it.
const nextConfig: NextConfig = {
  output: 'export',
  basePath: '/pfp-hub-messaging-prototype',
  // An address is a folder with its index.html, which every static host serves.
  trailingSlash: true,
  // Next's badge in a corner of every page in development: it would be in every screenshot.
  devIndicators: false,
}

export default nextConfig
