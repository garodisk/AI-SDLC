import { openerOf } from './useReturnFocus';

describe('openerOf', () => {
  afterEach(() => document.body.replaceChildren());

  it("gives a menu item's menu button, since the menu is gone when a dialog closes", () => {
    document.body.innerHTML = `
      <button id="trigger-1">⋯</button>
      <div role="menu" aria-labelledby="trigger-1"><div role="menuitem" id="item">Edit</div></div>`;
    expect(openerOf(document.getElementById('item'))).toBe(document.getElementById('trigger-1'));
  });

  it('gives anything else as it is', () => {
    document.body.innerHTML = '<button id="plain">New deal</button>';
    const plain = document.getElementById('plain');
    expect(openerOf(plain)).toBe(plain);
    expect(openerOf(null)).toBeNull();
  });
});
