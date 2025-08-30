/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    GOOGLE_CREDENTIALS_PATH: process.env.GOOGLE_CREDENTIALS_PATH || './credentials/google-sheets-credentials.json',
  },
  webpack: (config, { isServer }) => {
    // Fixes npm packages that depend on node modules
    if (isServer) {
      config.externals.push({
        'sqlite3': 'commonjs sqlite3',
        'playwright': 'commonjs playwright',
      });
    }
    return config;
  },
}

module.exports = nextConfig