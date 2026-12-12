// MUSEO_DIST_DIR lets a second server build into its own directory, so running a
// dev server alongside a long-lived `npm start` does not overwrite the build the
// other one is serving. Unset, it behaves exactly as before.
//
// MUSEO_VIVERSE=1 builds the static visitor edition for VIVERSE instead: only
// files named *.viverse.tsx are routes (so every API route and server page is
// left out), and the result is plain files in out-viverse/ — see
// scripts/viverse/build.sh.
const viverse = process.env.MUSEO_VIVERSE === '1';
export default viverse ? {
  devIndicators: false,
  output: 'export',
  distDir: 'out-viverse',
  pageExtensions: ['viverse.tsx'],
  images: {unoptimized: true},
  env: {NEXT_PUBLIC_MUSEO_STATIC: '1'},
} : {
  devIndicators: false,
  distDir: process.env.MUSEO_DIST_DIR || '.next',
};
