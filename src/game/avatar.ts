export type HairStyle = 'short' | 'long' | 'curly' | 'bob' | 'spiky' | 'bun' | 'bald';
export type HatStyle = 'none' | 'cap' | 'beanie' | 'crown' | 'headphones' | 'beret' | 'tophat';
export type GlassesStyle = 'none' | 'round' | 'square' | 'sunglasses' | 'visor';
export type BeardStyle = 'none' | 'stubble' | 'full' | 'mustache' | 'goatee';
export type AccessoryStyle = 'none' | 'scarf' | 'bow' | 'necklace' | 'mic';
export type AvatarStyle = 'neutral' | 'masc' | 'fem';

export interface AvatarLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  clothing: string;
  hat: HatStyle;
  glasses: GlassesStyle;
  beard: BeardStyle;
  accessory: AccessoryStyle;
  gender: AvatarStyle;
}

export interface Swatch {
  value: string;
  label: string;
}

export const SKIN_TONES: readonly Swatch[] = [
  { value: '#f5d7bf', label: 'Pele clara' },
  { value: '#e4b895', label: 'Pele pêssego' },
  { value: '#c88b5f', label: 'Pele dourada' },
  { value: '#9d6241', label: 'Pele marrom' },
  { value: '#6f422d', label: 'Pele escura' },
  { value: '#4a2b1d', label: 'Pele retinta' },
];

export const HAIR_TONES: readonly Swatch[] = [
  { value: '#1f1816', label: 'Preto' },
  { value: '#4b3022', label: 'Castanho escuro' },
  { value: '#85532f', label: 'Castanho claro' },
  { value: '#c99347', label: 'Loiro mel' },
  { value: '#dfd4b8', label: 'Platinado' },
  { value: '#b84a35', label: 'Ruivo' },
  { value: '#5c4982', label: 'Roxo' },
  { value: '#2e7d7b', label: 'Turquesa' },
];

export const CLOTHING_TONES: readonly Swatch[] = [
  { value: '#426b85', label: 'Azul palco' },
  { value: '#b8463e', label: 'Vermelho rubi' },
  { value: '#467a63', label: 'Verde esmeralda' },
  { value: '#725596', label: 'Violeta' },
  { value: '#d09438', label: 'Âmbar' },
  { value: '#2e3340', label: 'Grafite' },
  { value: '#c96488', label: 'Rosa' },
];

export const HAIR_STYLES: readonly { value: HairStyle; label: string }[] = [
  { value: 'short', label: 'Curto' },
  { value: 'long', label: 'Longo' },
  { value: 'curly', label: 'Cacheado' },
  { value: 'bob', label: 'Chanel' },
  { value: 'spiky', label: 'Espetado' },
  { value: 'bun', label: 'Coque' },
  { value: 'bald', label: 'Careca' },
];

export const HAT_STYLES: readonly { value: HatStyle; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'headphones', label: 'Fone de estúdio' },
  { value: 'cap', label: 'Boné' },
  { value: 'beanie', label: 'Gorro' },
  { value: 'beret', label: 'Boina' },
  { value: 'tophat', label: 'Cartola' },
  { value: 'crown', label: 'Coroa' },
];

export const GLASSES_STYLES: readonly { value: GlassesStyle; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'round', label: 'Redondo' },
  { value: 'square', label: 'Quadrado' },
  { value: 'sunglasses', label: 'Escuros' },
  { value: 'visor', label: 'Visor' },
];

export const BEARD_STYLES: readonly { value: BeardStyle; label: string }[] = [
  { value: 'none', label: 'Sem barba' },
  { value: 'stubble', label: 'Por fazer' },
  { value: 'goatee', label: 'Cavanhaque' },
  { value: 'mustache', label: 'Bigode' },
  { value: 'full', label: 'Cheia' },
];

export const ACCESSORY_STYLES: readonly { value: AccessoryStyle; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'scarf', label: 'Cachecol' },
  { value: 'bow', label: 'Gravata borboleta' },
  { value: 'necklace', label: 'Cordão dourado' },
  { value: 'mic', label: 'Microfone' },
];

export const AVATAR_STYLES: readonly { value: AvatarStyle; label: string }[] = [
  { value: 'neutral', label: 'Neutro' },
  { value: 'masc', label: 'Masculino' },
  { value: 'fem', label: 'Feminino' },
];

export const DEFAULT_AVATAR: AvatarLook = {
  skin: '#c88b5f',
  hair: '#1f1816',
  hairStyle: 'short',
  clothing: '#426b85',
  hat: 'headphones',
  glasses: 'none',
  beard: 'none',
  accessory: 'none',
  gender: 'neutral',
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const oneOf = <T extends string>(list: readonly { value: T }[], value: unknown): value is T =>
  typeof value === 'string' && list.some((item) => item.value === value);

export function parseAvatar(raw: unknown): AvatarLook | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const candidate = raw as Record<string, unknown>;
  const { skin, hair, hairStyle, clothing, hat, glasses, beard, accessory, gender } = candidate;
  if (typeof skin !== 'string' || !HEX.test(skin)) return null;
  if (typeof hair !== 'string' || !HEX.test(hair)) return null;
  if (typeof clothing !== 'string' || !HEX.test(clothing)) return null;
  if (!oneOf(HAIR_STYLES, hairStyle)) return null;
  if (!oneOf(HAT_STYLES, hat)) return null;
  if (!oneOf(GLASSES_STYLES, glasses)) return null;
  if (!oneOf(BEARD_STYLES, beard)) return null;
  if (!oneOf(AVATAR_STYLES, gender)) return null;
  const resolvedAccessory: AccessoryStyle =
    accessory === undefined ? 'none' : oneOf(ACCESSORY_STYLES, accessory) ? accessory : (null as unknown as AccessoryStyle);
  if (resolvedAccessory === null) return null;
  return {
    skin: skin.toLowerCase(),
    hair: hair.toLowerCase(),
    hairStyle,
    clothing: clothing.toLowerCase(),
    hat,
    glasses,
    beard,
    accessory: resolvedAccessory,
    gender,
  };
}

export function avatarKey(look: AvatarLook): string {
  return [
    look.skin,
    look.hair,
    look.hairStyle,
    look.clothing,
    look.hat,
    look.glasses,
    look.beard,
    look.accessory,
    look.gender,
  ].join('|');
}

const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export function randomAvatar(): AvatarLook {
  const gender = pick(AVATAR_STYLES).value;
  return {
    skin: pick(SKIN_TONES).value,
    hair: pick(HAIR_TONES).value,
    hairStyle: pick(HAIR_STYLES).value,
    clothing: pick(CLOTHING_TONES).value,
    hat: pick(HAT_STYLES).value,
    glasses: Math.random() < 0.55 ? pick(GLASSES_STYLES.slice(1)).value : 'none',
    beard: gender === 'fem' ? 'none' : Math.random() < 0.45 ? pick(BEARD_STYLES.slice(1)).value : 'none',
    accessory: Math.random() < 0.65 ? pick(ACCESSORY_STYLES.slice(1)).value : 'none',
    gender,
  };
}
