import { render } from '@testing-library/react';
import { findToastButton } from './render';

describe('findToastButton', () => {
  it('waits until the area around the button accepts clicks', async () => {
    const { container } = render(
      <div style={{ pointerEvents: 'none' }}>
        <button type="button">Undo</button>
      </div>,
    );
    const area = container.firstElementChild as HTMLElement;
    let found = false;
    const finding = findToastButton('Undo').then((button) => {
      found = true;
      return button;
    });

    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(found).toBe(false);

    area.style.pointerEvents = '';
    expect(await finding).toHaveTextContent('Undo');
  });
});
