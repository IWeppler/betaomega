// Each app's poster, in high resolution: the panel's icons are 64 px and blurred when stretched to a card. All are vertical, shown at 3:4;
// `position` keeps each poster's title inside that frame (Fropexio's sits at the very top, Yakuchil's 9:16 one is centred a little high).
// An app without a poster falls back to its panel icon, then to its initial. Used by the start page and the profile's cards.
export const posters: Record<string, { src: string; position: string }> = {
  comidasdelcielo: { src: "/yodhkum.jpeg", position: "50% 50%" },
  fropexio: { src: "/fropexio.jpeg", position: "50% 0%" },
  iqusion: { src: "/iqusion-logo.jpeg", position: "50% 50%" },
  katawmgil: { src: "/zakiel-logo.jpeg", position: "50% 50%" },
  yakuchil: { src: "/yakuchil-logo.jpeg", position: "50% 30%" },
};
