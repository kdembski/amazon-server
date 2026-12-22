// Custom emojis of the Discord server the alerts go to; a re-uploaded emoji gets a new id.
export const EMOJIS = {
  check: { name: "check", id: "1584846573450432554" },
  question: { name: "question", id: "1584846577284030464" },
  google: { name: "google", id: "1576896483024834650" },
  allegro: { name: "allegro", id: "1584865629779923035" },
  // The bare logo, without the round background of the site icons
  allegroLogo: { name: "allegro", id: "1576896536724373504" },
  ceneo: { name: "ceneo", id: "1584865632405430286" },
  skapiec: { name: "skapiec", id: "1584865636260126921" },
};

// Flags of equal size with transparent margins, by lower-case country code
const FLAGS: Record<string, string> = {
  pl: "1584841943030960230",
  de: "1584841945480433735",
  fr: "1584841947187781682",
  it: "1584841950044098731",
  es: "1584841951558242439",
  nl: "1584841953944539137",
  se: "1584841956616446095",
  be: "1584841958680166410",
  ie: "1584841960651235388",
  gb: "1584841962429874239",
};

const SITE_ICONS: Record<string, { name: string; id: string }> = {
  allegro: EMOJIS.allegro,
  ceneo: EMOJIS.ceneo,
  skąpiec: EMOJIS.skapiec,
};

export const formatEmoji = ({ name, id }: { name: string; id: string }) => `<:${name}:${id}>`;

// Without a server flag, the two regional indicator letters Discord shows as the country's flag
export const getFlag = (code: string) => {
  const lower = code.toLowerCase();
  const id = FLAGS[lower];
  if (id) return formatEmoji({ name: `flag_${lower}`, id });
  return String.fromCodePoint(...[...lower].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 97));
};

export const getSiteIcon = (site: string) => {
  const emoji = SITE_ICONS[site.toLowerCase()];
  return emoji ? formatEmoji(emoji) : null;
};

// A space and a thin space after an emoji: a little wider than a space alone.
export const ICON_GAP = " \u2009";
