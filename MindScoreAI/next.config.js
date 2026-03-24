const path = require('path')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // proxy API requests through the frontend so both services appear on the same host
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:5000/api/:path*',
      },
    ]
  },
  // ensure turbopack uses the correct workspace root
  turbopack: {
    root: path.resolve(__dirname),
  },
}

module.exports = nextConfig
