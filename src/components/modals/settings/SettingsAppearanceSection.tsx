import { Check, Globe, Monitor, Moon, Palette, Sun, SunMoon, Vibrate } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import type { AnimationStyle, ColorMode, Settings } from '../../../types';
import { haptic, setHapticsEnabled } from '../../../utils/haptics';
import { MONO_HUES, THEME_LIST } from '../../../utils/themes';
import { Segmented } from '../../common/Controls';
import { SettingsSection, SubSection, ToggleRow } from './SettingsParts';

export function SettingsAppearanceSection({
  patch,
}: {
  patch: (change: Partial<Settings>) => void;
}) {
  const { state, mutate, t, lang } = useApp();
  const { settings } = state;

  const modes: Array<{ value: ColorMode; label: string; icon: React.ReactNode }> = [
    { value: 'light', label: t.settings.light, icon: <Sun size={14} /> },
    { value: 'lite-dark', label: t.settings.liteDark, icon: <SunMoon size={14} /> },
    { value: 'dark', label: t.settings.dark, icon: <Moon size={14} /> },
    { value: 'system', label: t.settings.system, icon: <Monitor size={14} /> },
  ];

  return (
    <>
      {/* 1. Language */}
      <SettingsSection icon={<Globe size={17} />} tone="SR" title={t.settings.language} defaultOpen={false}>
        <Segmented
          value={lang}
          label={t.settings.language}
          options={[{ value: 'en', label: 'English' }, { value: 'it', label: 'Italiano' }]}
          onChange={(language) => mutate((s) => (s.profile ? { ...s, profile: { ...s.profile, language } } : s))}
        />
      </SettingsSection>

      {/* 2. Theme */}
      <SettingsSection icon={<Palette size={17} />} tone="HB" title={t.settings.appearance} defaultOpen={false}>
        <SubSection title={t.settings.mode}>
          <div role="group" aria-label={t.settings.mode} className="grid grid-cols-4 gap-1.5">
            {modes.map((m) => {
              const active = settings.colorMode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => patch({ colorMode: m.value })}
                  className={`pressable flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border py-2 px-1 text-center text-[11px] font-extrabold transition-colors ${
                    active
                      ? 'border-ink bg-ink text-on-ink'
                      : 'border-line bg-inset text-muted hover:bg-hover'
                  }`}
                >
                  {m.icon}
                  <span className="truncate">{m.label}</span>
                </button>
              );
            })}
          </div>
        </SubSection>

        <SubSection title={t.settings.theme}>
          <div role="group" aria-label={t.settings.theme} className="grid grid-cols-2 gap-1.5">
            {THEME_LIST.map((theme) => {
              const active = settings.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => patch({ theme: theme.id })}
                  className={`pressable flex min-w-0 flex-col gap-1 rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${active ? 'border-ink bg-card' : 'border-line bg-inset hover:bg-hover'}`}
                >
                  <span className="flex items-center gap-1" aria-hidden="true">
                    {theme.swatches.map((swatch) => (
                      <span key={swatch} className="size-3.5 rounded-full border border-line" style={{ backgroundColor: swatch }} />
                    ))}
                    {active && <Check size={13} className="ml-auto text-ink" strokeWidth={3} />}
                  </span>
                  <span className="truncate text-xs font-extrabold text-ink">{theme.name[lang]}</span>
                  {active && <span className="sr-only">{t.settings.themeSelected}</span>}
                </button>
              );
            })}
          </div>
        </SubSection>

        {settings.theme === 'mono' && (
          <SubSection title={t.settings.monoHue} hint={t.settings.monoHueHint}>
            <div role="group" aria-label={t.settings.monoHue} className="flex flex-wrap gap-2">
              {MONO_HUES.map((hue) => {
                const active = settings.monoHue === hue.hex;
                return (
                  <button
                    key={hue.id}
                    type="button"
                    aria-pressed={active}
                    aria-label={hue.label[lang]}
                    title={hue.label[lang]}
                    onClick={() => patch({ monoHue: hue.hex })}
                    className={`pressable grid size-9 place-items-center rounded-full border-2 ${active ? 'border-ink' : 'border-line'}`}
                  >
                    <span className="size-6 rounded-full" style={{ backgroundColor: hue.hex }} />
                  </button>
                );
              })}
            </div>
          </SubSection>
        )}

        <SubSection title={t.settings.animations} hint={t.settings.animationsHint}>
          <Segmented<AnimationStyle>
            value={settings.animationStyle ?? 'normal'}
            label={t.settings.animations}
            uniform
            options={[
              { value: 'normal', label: t.settings.animationsNormal },
              { value: 'fast', label: t.settings.animationsFast },
            ]}
            onChange={(animationStyle) => patch({ animationStyle })}
          />
        </SubSection>

        <ToggleRow
          icon={<Vibrate size={16} />}
          tone="HB"
          title={t.settings.hapticsTitle}
          description={t.settings.hapticsDesc}
          on={settings.hapticsEnabled !== false}
          onToggle={() => {
            const next = settings.hapticsEnabled === false;
            setHapticsEnabled(next);
            if (next) haptic('medium');
            patch({ hapticsEnabled: next });
          }}
        />
      </SettingsSection>
    </>
  );
}
