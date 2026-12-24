import { render, screen } from '@testing-library/react';
import type { ActivityType } from '../api/activities';
import { ActivityIcon } from './ActivityIcon';

describe('ActivityIcon', () => {
  it.each<[ActivityType, string]>([
    ['note', 'Note'],
    ['call', 'Call'],
    ['email', 'Email'],
    ['stage_change', 'Stage change'],
  ])('names a %s entry "%s" for people who cannot see the icon', (type, label) => {
    render(<ActivityIcon type={type} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByTitle(label)).toBeInTheDocument();
  });
});
