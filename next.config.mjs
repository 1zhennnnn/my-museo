// MUSEO_DIST_DIR lets a second server build into its own directory, so running a
// dev server alongside a long-lived `npm start` does not overwrite the build the
// other one is serving. Unset, it behaves exactly as before.
export default {
  devIndicators: false,
  distDir: process.env.MUSEO_DIST_DIR || '.next',
};
