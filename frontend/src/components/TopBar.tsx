import { SearchBox } from './SearchBox';
import { UserMenu } from './UserMenu';
import './topbar.css';

/**
 * The slim bar across the top of every page. It has no surface of its own, so the page shows
 * through. The search box sits on the left and the user menu on the right.
 */
export function TopBar() {
  return (
    <div className="top-bar">
      <SearchBox />
      <UserMenu />
    </div>
  );
}
