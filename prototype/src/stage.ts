/** Umschalter Handy/Tablet neben der App. Gehört nur zur Vorschau, nicht zur App. */
export function setUpDeviceSwitch(): void {
  const stage = document.querySelector<HTMLElement>('.stage');
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-show]');
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      if (stage) stage.dataset['device'] = button.dataset['show'];
      buttons.forEach((entry) => entry.setAttribute('aria-pressed', String(entry === button)));
    }),
  );
}
