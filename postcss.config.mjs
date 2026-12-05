// Tailwind is here for the components pulled in through the shadcn / 21st
// registries. It must never restyle what was already written in plain CSS:
// see src/app/tailwind.css for how that is kept true.
export default {plugins:{'@tailwindcss/postcss':{}}};
