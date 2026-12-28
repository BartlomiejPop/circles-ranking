import type { UiSound } from '../audio/types';
import type { Settings } from '../meta/types';
import { button, el } from './dom';
import { createModal, type Modal } from './modal';

type VolumeKey = 'sfxVolume' | 'musicVolume';
type SwitchKey = 'muted' | 'reducedMotion' | 'screenShake';

interface SettingsPanelOptions {
  onChange(patch: Partial<Settings>): void;
  onReset(): void;
  onSound(sound: UiSound): void;
  requestClose(): void;
}

export interface SettingsPanel {
  modal: Modal;
  sync(settings: Settings): void;
  open(): void;
}

export function createSettingsPanel(
  options: SettingsPanelOptions
): SettingsPanel {
  const modal = createModal('Settings', options.requestClose);
  const syncers: ((settings: Settings) => void)[] = [];

  const slider = (key: VolumeKey, label: string): HTMLElement => {
    const input = el('input', {
      class: 'c-slider__input',
      attrs: { type: 'range', min: '0', max: '100', step: '5' },
    });
    const value = el('span', 'c-slider__value');
    const show = (percent: number): void => {
      value.textContent = `${percent}%`;
      input.style.setProperty('--fill', `${percent}%`);
      input.setAttribute('aria-valuetext', `${percent}%`);
    };
    input.addEventListener('input', () => {
      const percent = Number(input.value);
      show(percent);
      options.onChange({ [key]: percent / 100 });
    });
    // One sound when the player lets go, so that they hear the new volume.
    input.addEventListener('change', () => options.onSound('toggle'));
    syncers.push(settings => {
      const percent = Math.round(settings[key] * 100);
      input.value = String(percent);
      show(percent);
    });
    return el(
      'label',
      'c-slider',
      el('span', 'c-slider__label', label),
      value,
      input
    );
  };

  const toggle = (key: SwitchKey, label: string, note: string): HTMLElement => {
    let on = false;
    const control = button(
      { class: 'c-switch', attrs: { role: 'switch' } },
      () => {
        options.onChange({ [key]: !on });
        options.onSound('toggle');
      },
      el(
        'span',
        'c-switch__text',
        el('span', 'c-switch__label', label),
        el('span', 'c-switch__note', note)
      ),
      el('span', 'c-switch__track')
    );
    syncers.push(settings => {
      on = settings[key];
      control.setAttribute('aria-checked', String(on));
    });
    return control;
  };

  const askButton = button(
    'c-btn c-btn--quiet',
    () => {
      options.onSound('click');
      setAsking(true);
      cancelButton.focus();
    },
    'Reset progress'
  );
  const cancelButton = button(
    'c-btn c-btn--quiet',
    () => {
      options.onSound('click');
      setAsking(false);
      askButton.focus();
    },
    'Keep my progress'
  );
  const confirmButton = button(
    'c-btn c-btn--danger',
    () => {
      options.onSound('click');
      setAsking(false);
      done.textContent = 'Your progress is deleted.';
      askButton.focus();
      options.onReset();
    },
    'Delete my progress'
  );
  const confirm = el(
    'div',
    'c-reset__confirm',
    el(
      'p',
      'c-reset__text',
      'This deletes your best score, rank and achievements. You cannot undo it.'
    ),
    el('div', 'c-reset__buttons', cancelButton, confirmButton)
  );
  const done = el('p', { class: 'c-reset__done', attrs: { role: 'status' } });

  function setAsking(asking: boolean): void {
    askButton.hidden = asking;
    confirm.hidden = !asking;
    done.textContent = '';
  }
  setAsking(false);

  modal.body.append(
    slider('sfxVolume', 'Effects volume'),
    slider('musicVolume', 'Music volume'),
    toggle('muted', 'Mute', 'No sound at all'),
    toggle(
      'reducedMotion',
      'Reduced motion',
      'Less movement and fewer flashes'
    ),
    toggle('screenShake', 'Screen shake', 'The screen moves on big hits'),
    el('div', 'c-reset', askButton, confirm, done)
  );

  return {
    modal,
    sync: settings => syncers.forEach(sync => sync(settings)),
    open() {
      setAsking(false);
      modal.open();
    },
  };
}
