import { createContext, useContext } from "react";

// When an SEO page is rendered inside a project workspace tab it is "embedded":
// the project is fixed, the page title / project picker are hidden, and the
// workspace supplies the surrounding chrome. Outside a workspace the value is null.
export const SeoEmbedContext = createContext(null);

export const useSeoEmbed = () => useContext(SeoEmbedContext);
