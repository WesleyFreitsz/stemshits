'use client';

import {
  ACCESSORY_STYLES,
  AVATAR_STYLES,
  BEARD_STYLES,
  CLOTHING_TONES,
  GLASSES_STYLES,
  HAIR_STYLES,
  HAIR_TONES,
  HAT_STYLES,
  randomAvatar,
  SKIN_TONES,
  type AvatarLook,
  type Swatch,
} from '../../game/avatar';

function SwatchRow({
  label,
  swatches,
  value,
  onSelect,
}: {
  label: string;
  swatches: readonly Swatch[];
  value: string;
  onSelect: (next: string) => void;
}) {
  return (
    <div className="avatar-swatches" role="radiogroup" aria-label={label}>
      <span className="avatar-swatch-label">{label}</span>
      <div className="avatar-swatch-list">
        {swatches.map((swatch) => {
          const active = value.toLowerCase() === swatch.value.toLowerCase();
          return (
            <button
              key={swatch.value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${label}: ${swatch.label}`}
              title={swatch.label}
              className={active ? 'swatch active' : 'swatch'}
              style={{ background: swatch.value }}
              onClick={() => onSelect(swatch.value)}
            />
          );
        })}
      </div>
    </div>
  );
}

export function AvatarEditor({
  value,
  onChange,
}: {
  value: AvatarLook;
  onChange: (next: AvatarLook) => void;
}) {
  function update<K extends keyof AvatarLook>(key: K, next: AvatarLook[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="avatar-editor">
      <div className="avatar-editor-head">
        <h2>Seu personagem</h2>
        <button type="button" className="enamel dark avatar-random" onClick={() => onChange(randomAvatar())}>
          Sortear
        </button>
      </div>

      <SwatchRow label="Pele" swatches={SKIN_TONES} value={value.skin} onSelect={(next) => update('skin', next)} />
      <SwatchRow label="Cabelo" swatches={HAIR_TONES} value={value.hair} onSelect={(next) => update('hair', next)} />
      <SwatchRow label="Roupa" swatches={CLOTHING_TONES} value={value.clothing} onSelect={(next) => update('clothing', next)} />

      <div className="avatar-select-grid">
        <label>
          <span>Estilo</span>
          <select value={value.gender} onChange={(event) => update('gender', event.target.value as AvatarLook['gender'])}>
            {AVATAR_STYLES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Corte</span>
          <select
            value={value.hairStyle}
            onChange={(event) => update('hairStyle', event.target.value as AvatarLook['hairStyle'])}
          >
            {HAIR_STYLES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Cabeça</span>
          <select value={value.hat} onChange={(event) => update('hat', event.target.value as AvatarLook['hat'])}>
            {HAT_STYLES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Óculos</span>
          <select value={value.glasses} onChange={(event) => update('glasses', event.target.value as AvatarLook['glasses'])}>
            {GLASSES_STYLES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Barba</span>
          <select value={value.beard} onChange={(event) => update('beard', event.target.value as AvatarLook['beard'])}>
            {BEARD_STYLES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Acessório</span>
          <select
            value={value.accessory}
            onChange={(event) => update('accessory', event.target.value as AvatarLook['accessory'])}
          >
            {ACCESSORY_STYLES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
