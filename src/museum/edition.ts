// The VIVERSE visitor edition is a static build with no server behind it
// (next.config.mjs sets this when MUSEO_VIVERSE=1). Visiting works the same;
// anything that writes, asks the AI or needs an account is left out.
export const staticEdition=process.env.NEXT_PUBLIC_MUSEO_STATIC==='1';
