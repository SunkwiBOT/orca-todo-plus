// ! A symbol may be followed by U+FE0F, which emoji keyboards add to "✔" and "☑".
export const SYMBOL_PATTERN =
  /^(\s*)(?!--|––|——)(?:([-❍❑■⬜□☐▪▫–—≡→›]|\[ ?\])|([✔✓☑+]|\[[x+]\])|([✘x]|\[-\]))\uFE0F?\s/iu;
